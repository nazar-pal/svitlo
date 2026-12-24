import { eq } from 'drizzle-orm'

import {
  invitations,
  organizationMembers,
  organizations,
  user
} from '@/data/server/db-schema'

import { handleInvitations } from '../../handlers/invitations'
import { IDS, seedInvitation } from '../seed-server'
import { setupServerHandlersFixture } from './fixture'

const fixture = setupServerHandlersFixture()

describe('handleInvitations', () => {
  it('insert: admin creates invitation', async () => {
    const newId = crypto.randomUUID()
    const result = await handleInvitations(
      fixture.makeCtx({
        op: 'insert',
        id: newId,
        data: {
          organization_id: IDS.org,
          invitee_email: 'new@test.com',
          invited_by_user_id: IDS.admin
        }
      })
    )
    expect(result.ok).toBe(true)
    const row = await fixture.testDb.db.query.invitations.findFirst({
      where: eq(invitations.id, newId)
    })
    expect(row).toBeDefined()
    expect(row!.inviteeEmail).toBe('new@test.com')
    expect(row!.inviteeUserId).toBeNull()
  })

  // SECURITY: the row syncs to the inviter
  it('insert: does not reveal that the invitee has an account', async () => {
    const newId = crypto.randomUUID()
    const result = await handleInvitations(
      fixture.makeCtx({
        op: 'insert',
        id: newId,
        data: {
          organization_id: IDS.org,
          invitee_email: 'OUTSIDER@test.com',
          invitee_user_id: IDS.outsider,
          invited_by_user_id: IDS.admin
        }
      })
    )
    expect(result.ok).toBe(true)
    const row = await fixture.testDb.db.query.invitations.findFirst({
      where: eq(invitations.id, newId)
    })
    expect(row!.inviteeUserId).toBeNull()
  })

  it('insert: non-admin denied', async () => {
    const result = await handleInvitations(
      fixture.makeCtx({
        op: 'insert',
        userId: IDS.member,
        data: {
          organization_id: IDS.org,
          invitee_email: 'x@test.com',
          invited_by_user_id: IDS.member
        }
      })
    )
    expect(result.ok).toBe(false)
  })

  it('delete: admin cancels', async () => {
    await seedInvitation(fixture.testDb.db)
    const result = await handleInvitations(
      fixture.makeCtx({ op: 'delete', id: IDS.invitation })
    )
    expect(result.ok).toBe(true)
    const row = await fixture.testDb.db.query.invitations.findFirst({
      where: eq(invitations.id, IDS.invitation)
    })
    expect(row).toBeUndefined()
  })

  // SECURITY: case-insensitive email comparison
  it('delete: invitee declines (case-insensitive email)', async () => {
    await seedInvitation(fixture.testDb.db, 'Test@Example.com')
    const result = await handleInvitations(
      fixture.makeCtx({
        op: 'delete',
        id: IDS.invitation,
        userId: IDS.outsider,
        userEmail: 'test@example.com'
      })
    )
    expect(result.ok).toBe(true)
  })

  it('delete: accepts a retry when the first upload declines meanwhile', async () => {
    await seedInvitation(fixture.testDb.db, 'outsider@test.com')
    const makeDeclineCtx = () =>
      fixture.makeCtx({
        op: 'delete',
        id: IDS.invitation,
        userId: IDS.outsider,
        userEmail: 'outsider@test.com'
      })
    const retry = makeDeclineCtx()
    const { declineInvitation } = retry.checks.invitations
    jest
      .spyOn(retry.checks.invitations, 'declineInvitation')
      .mockImplementation(async args => {
        expect(await handleInvitations(makeDeclineCtx())).toEqual({ ok: true })
        return declineInvitation(args)
      })

    expect(await handleInvitations(retry)).toEqual({ ok: true })
    expect(await fixture.testDb.db.select().from(invitations)).toHaveLength(0)
  })

  it('delete: already deleted returns ok', async () => {
    const result = await handleInvitations(
      fixture.makeCtx({ op: 'delete', id: crypto.randomUUID() })
    )
    expect(result.ok).toBe(true)
  })

  it('insert: duplicate invitation for same org+email is idempotent (onConflictDoNothing)', async () => {
    await seedInvitation(fixture.testDb.db)
    const duplicateId = crypto.randomUUID()
    const result = await handleInvitations(
      fixture.makeCtx({
        op: 'insert',
        id: duplicateId,
        data: {
          organization_id: IDS.org,
          invitee_email: 'invitee@test.com',
          invited_by_user_id: IDS.admin
        }
      })
    )
    expect(result.ok).toBe(true)
    const rows = await fixture.testDb.db
      .select()
      .from(invitations)
      .where(eq(invitations.organizationId, IDS.org))
    expect(rows).toHaveLength(1)
    expect(rows[0].id).toBe(IDS.invitation)
  })

  it('delete: unauthorized (neither admin nor invitee)', async () => {
    await seedInvitation(fixture.testDb.db, 'someone@test.com')
    const result = await handleInvitations(
      fixture.makeCtx({
        op: 'delete',
        id: IDS.invitation,
        userId: IDS.outsider,
        userEmail: 'wrong@test.com'
      })
    )
    expect(result.ok).toBe(false)
  })

  it('invalid op (update) denied', async () => {
    const result = await handleInvitations(fixture.makeCtx({ op: 'update' }))
    expect(result.ok).toBe(false)
  })

  // PG CHECK constraint
  it('insert: PG rejects empty invitee email via CHECK constraint', async () => {
    const result = handleInvitations(
      fixture.makeCtx({
        op: 'insert',
        data: {
          organization_id: IDS.org,
          invitee_email: '  ',
          invited_by_user_id: IDS.admin
        }
      })
    )
    await expect(result).rejects.toThrow()
  })

  const invite = (inviteeEmail: string, invitedBy: string = IDS.admin) =>
    handleInvitations(
      fixture.makeCtx({
        op: 'insert',
        data: {
          organization_id: IDS.org,
          invitee_email: inviteeEmail,
          invited_by_user_id: invitedBy
        }
      })
    )

  // SECURITY: the inviter's profile syncs to the invitee
  it('insert: forces invitedByUserId to caller', async () => {
    await invite('new@test.com', IDS.outsider)
    const [row] = await fixture.testDb.db.select().from(invitations)
    expect(row.invitedByUserId).toBe(IDS.admin)
  })

  it('insert: normalizes the email, so case cannot bypass uniqueness', async () => {
    await invite(' New@Test.com ')
    await invite('new@test.com')
    const rows = await fixture.testDb.db.select().from(invitations)
    expect(rows).toMatchObject([{ inviteeEmail: 'new@test.com' }])
  })

  it.each([
    ['a current member', 'member@test.com'],
    ['the admin', 'admin@test.com']
  ])('insert: creates no invitation for %s', async (_name, email) => {
    expect(await invite(email)).toEqual({ ok: true })
    expect(await fixture.testDb.db.select().from(invitations)).toHaveLength(0)
  })

  it.each(['member', 'admin', 'invitee'])(
    'insert: invites the %s of another organization',
    async role => {
      const db = fixture.testDb.db
      const organizationId = crypto.randomUUID()
      await db.insert(organizations).values({
        id: organizationId,
        name: 'Another Org',
        adminUserId: role === 'admin' ? IDS.outsider : IDS.member
      })
      if (role === 'member')
        await db
          .insert(organizationMembers)
          .values({ organizationId, userId: IDS.outsider })
      if (role === 'invitee')
        await db.insert(invitations).values({
          organizationId,
          inviteeEmail: 'outsider@test.com',
          invitedByUserId: IDS.member
        })

      expect(await invite('outsider@test.com')).toEqual({ ok: true })
      const rows = await db
        .select()
        .from(invitations)
        .where(eq(invitations.organizationId, IDS.org))
      expect(rows).toMatchObject([{ inviteeEmail: 'outsider@test.com' }])
    }
  )

  it.each([
    { dev: false, expected: { ok: false, error: 'EMAIL_NOT_VERIFIED' } },
    { dev: true, expected: { ok: true } }
  ])(
    'delete: unverified invitee when __DEV__ is $dev → declined: $expected.ok',
    async ({ dev, expected }) => {
      Object.assign(globalThis, { __DEV__: dev })
      await seedInvitation(fixture.testDb.db, 'outsider@test.com')
      await fixture.testDb.db
        .update(user)
        .set({ emailVerified: false })
        .where(eq(user.id, IDS.outsider))

      const result = await handleInvitations(
        fixture.makeCtx({
          op: 'delete',
          id: IDS.invitation,
          userId: IDS.outsider,
          userEmail: 'outsider@test.com'
        })
      )
      expect(result).toEqual(expected)
      expect(await fixture.testDb.db.select().from(invitations)).toHaveLength(
        expected.ok ? 0 : 1
      )
    }
  )
})
