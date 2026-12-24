import { eq } from 'drizzle-orm'

import {
  generatorUserAssignments,
  generators,
  invitations,
  organizationMembers,
  organizations,
  user
} from '@/data/server/db-schema'

import { handleOrganizationMembers } from '../../handlers/members'
import { IDS, seedAssignment, seedInvitation } from '../seed-server'
import { setupServerHandlersFixture } from './fixture'

const fixture = setupServerHandlersFixture()

describe('handleOrganizationMembers', () => {
  // SECURITY: joining takes the invitee's consent
  it('insert: admin cannot add someone without their consent', async () => {
    await seedInvitation(fixture.testDb.db, 'outsider@test.com')
    const newId = crypto.randomUUID()
    const result = await handleOrganizationMembers(
      fixture.makeCtx({
        op: 'insert',
        id: newId,
        data: { organization_id: IDS.org, user_id: IDS.outsider }
      })
    )
    expect(result.ok).toBe(false)
    const row = await fixture.testDb.db.query.organizationMembers.findFirst({
      where: eq(organizationMembers.id, newId)
    })
    expect(row).toBeUndefined()
  })

  function acceptAsOutsider(id: string = crypto.randomUUID()) {
    return handleOrganizationMembers(
      fixture.makeCtx({
        op: 'insert',
        id,
        userId: IDS.outsider,
        userEmail: 'outsider@test.com',
        data: { organization_id: IDS.org, user_id: IDS.outsider }
      })
    )
  }

  const outsiderMemberships = () =>
    fixture.testDb.db
      .select()
      .from(organizationMembers)
      .where(eq(organizationMembers.userId, IDS.outsider))

  it('insert: a lost-ack replay of an accept returns ok', async () => {
    await seedInvitation(fixture.testDb.db, 'outsider@test.com')
    const id = crypto.randomUUID()
    expect(await acceptAsOutsider(id)).toEqual({ ok: true })
    expect(await acceptAsOutsider(id)).toEqual({ ok: true })
    expect(await outsiderMemberships()).toHaveLength(1)
  })

  it('insert: accepts a retry when the first upload uses the invitation meanwhile', async () => {
    await seedInvitation(fixture.testDb.db, 'outsider@test.com')
    const id = crypto.randomUUID()
    const { invitations: query } = fixture.testDb.db.query
    const findFirst = query.findFirst.bind(query)
    // Stores the first upload right before the retry looks for the invitation.
    const spy = jest
      .spyOn(query, 'findFirst')
      .mockImplementationOnce(config => {
        const lookup = findFirst(config)
        const execute = lookup.execute.bind(lookup)
        jest.spyOn(lookup, 'execute').mockImplementation(async () => {
          expect(await acceptAsOutsider(id)).toEqual({ ok: true })
          return execute()
        })
        return lookup
      })
    try {
      expect(await acceptAsOutsider(id)).toEqual({ ok: true })
      expect(spy).toHaveBeenCalledTimes(2)
    } finally {
      spy.mockRestore()
    }
    expect(await outsiderMemberships()).toMatchObject([{ id }])
  })

  it('insert: accepting is all or nothing', async () => {
    await seedInvitation(fixture.testDb.db, 'outsider@test.com')
    const { client } = fixture.testDb
    await client.exec(`
      CREATE FUNCTION fail_delete() RETURNS trigger AS
        $$ BEGIN RAISE EXCEPTION 'connection lost'; END $$ LANGUAGE plpgsql;
      CREATE TRIGGER fail_delete BEFORE DELETE ON invitations
        FOR EACH ROW EXECUTE FUNCTION fail_delete();
    `)
    try {
      await expect(acceptAsOutsider()).rejects.toThrow()
    } finally {
      await client.exec(`DROP FUNCTION fail_delete CASCADE`)
    }
    expect(await outsiderMemberships()).toHaveLength(0)
    expect(await acceptAsOutsider()).toEqual({ ok: true })
  })

  it.each([
    { dev: false, result: { ok: false, error: 'EMAIL_NOT_VERIFIED' } },
    { dev: true, result: { ok: true } }
  ])(
    'insert: unverified email when __DEV__ is $dev → accepted: $result.ok',
    async ({ dev, result }) => {
      Object.assign(globalThis, { __DEV__: dev })
      await seedInvitation(fixture.testDb.db, 'outsider@test.com')
      await fixture.testDb.db
        .update(user)
        .set({ emailVerified: false })
        .where(eq(user.id, IDS.outsider))

      expect(await acceptAsOutsider()).toEqual(result)
      expect(await outsiderMemberships()).toHaveLength(result.ok ? 1 : 0)
    }
  )

  it('insert: an admin accepting a self-invitation gets no membership row', async () => {
    await seedInvitation(fixture.testDb.db, 'admin@test.com')
    const result = await handleOrganizationMembers(
      fixture.makeCtx({
        op: 'insert',
        data: { organization_id: IDS.org, user_id: IDS.admin }
      })
    )
    expect(result).toEqual({ ok: true })
    const db = fixture.testDb.db
    expect(await db.select().from(invitations)).toHaveLength(0)
    const rows = await db
      .select()
      .from(organizationMembers)
      .where(eq(organizationMembers.userId, IDS.admin))
    expect(rows).toHaveLength(0)
  })

  it('insert: user accepts own invitation', async () => {
    await seedInvitation(fixture.testDb.db, 'outsider@test.com')
    const newId = crypto.randomUUID()
    const result = await handleOrganizationMembers(
      fixture.makeCtx({
        op: 'insert',
        id: newId,
        userId: IDS.outsider,
        userEmail: 'outsider@test.com',
        data: { organization_id: IDS.org, user_id: IDS.outsider }
      })
    )
    expect(result.ok).toBe(true)
    const inv = await fixture.testDb.db.query.invitations.findFirst({
      where: eq(invitations.id, IDS.invitation)
    })
    expect(inv).toBeUndefined()
  })

  it('insert: user accepts but no invitation', async () => {
    const result = await handleOrganizationMembers(
      fixture.makeCtx({
        op: 'insert',
        userId: IDS.outsider,
        userEmail: 'outsider@test.com',
        data: { organization_id: IDS.org, user_id: IDS.outsider }
      })
    )
    expect(result).toEqual({ ok: false, error: 'INVITATION_NOT_FOUND' })
  })

  // SECURITY: an invitation opens only the organization it was sent for
  it('insert: an invitation counts only for its own organization', async () => {
    const db = fixture.testDb.db
    const organizationId = crypto.randomUUID()
    await db.insert(organizations).values({
      id: organizationId,
      name: 'Another Org',
      adminUserId: IDS.member
    })
    await db.insert(invitations).values({
      organizationId,
      inviteeEmail: 'outsider@test.com',
      invitedByUserId: IDS.member
    })

    expect(await acceptAsOutsider()).toEqual({
      ok: false,
      error: 'INVITATION_NOT_FOUND'
    })
    expect(await outsiderMemberships()).toHaveLength(0)

    await seedInvitation(db, 'outsider@test.com')
    expect(await acceptAsOutsider()).toEqual({ ok: true })
    expect(await db.select().from(invitations)).toMatchObject([
      { organizationId }
    ])
  })

  it('rejects non-admin non-self insert and creates no membership', async () => {
    const newId = crypto.randomUUID()
    const result = await handleOrganizationMembers(
      fixture.makeCtx({
        op: 'insert',
        id: newId,
        userId: IDS.member,
        data: { organization_id: IDS.org, user_id: IDS.outsider }
      })
    )
    expect(result.ok).toBe(false)

    const row = await fixture.testDb.db.query.organizationMembers.findFirst({
      where: eq(organizationMembers.id, newId)
    })
    expect(row).toBeUndefined()
  })

  it('delete: admin removes member (transfers assignments)', async () => {
    await seedAssignment(fixture.testDb.db, IDS.member)

    const result = await handleOrganizationMembers(
      fixture.makeCtx({ op: 'delete', id: IDS.membership })
    )
    expect(result.ok).toBe(true)

    const member = await fixture.testDb.db.query.organizationMembers.findFirst({
      where: eq(organizationMembers.id, IDS.membership)
    })
    expect(member).toBeUndefined()

    const adminAssignment =
      await fixture.testDb.db.query.generatorUserAssignments.findFirst({
        where: eq(generatorUserAssignments.userId, IDS.admin)
      })
    expect(adminAssignment).toBeDefined()
  })

  it('delete: keeps assignments in other organizations', async () => {
    const db = fixture.testDb.db
    const organizationId = crypto.randomUUID()
    const generatorId = crypto.randomUUID()
    await db.insert(organizations).values({
      id: organizationId,
      name: 'Another Org',
      adminUserId: IDS.outsider
    })
    await db.insert(generators).values({
      id: generatorId,
      organizationId,
      title: 'Hyundai HY3000',
      model: 'HY3000',
      maxConsecutiveRunHours: 8,
      requiredRestHours: 4
    })
    await db
      .insert(generatorUserAssignments)
      .values({ generatorId, userId: IDS.member })

    expect(
      await handleOrganizationMembers(
        fixture.makeCtx({ op: 'delete', id: IDS.membership })
      )
    ).toEqual({ ok: true })
    expect(await db.select().from(generatorUserAssignments)).toMatchObject([
      { generatorId, userId: IDS.member }
    ])
  })

  it('delete: keeps one assignment when the admin already has the generator', async () => {
    const db = fixture.testDb.db
    await seedAssignment(db, IDS.member)
    await db
      .insert(generatorUserAssignments)
      .values({ generatorId: IDS.generator, userId: IDS.admin })

    expect(
      await handleOrganizationMembers(
        fixture.makeCtx({ op: 'delete', id: IDS.membership })
      )
    ).toEqual({ ok: true })
    expect(await db.select().from(generatorUserAssignments)).toMatchObject([
      { generatorId: IDS.generator, userId: IDS.admin }
    ])
  })

  it('delete: transfers nothing when removing the member fails midway', async () => {
    await seedAssignment(fixture.testDb.db, IDS.member)
    const { client, db } = fixture.testDb
    await client.exec(`
      CREATE FUNCTION fail_delete() RETURNS trigger AS
        $$ BEGIN RAISE EXCEPTION 'connection lost'; END $$ LANGUAGE plpgsql;
      CREATE TRIGGER fail_delete BEFORE DELETE ON organization_members
        FOR EACH ROW EXECUTE FUNCTION fail_delete();
    `)
    const remove = () =>
      handleOrganizationMembers(
        fixture.makeCtx({ op: 'delete', id: IDS.membership })
      )
    try {
      await expect(remove()).rejects.toThrow()
    } finally {
      await client.exec(`DROP FUNCTION fail_delete CASCADE`)
    }
    expect(await db.select().from(generatorUserAssignments)).toMatchObject([
      { userId: IDS.member }
    ])

    expect(await remove()).toEqual({ ok: true })
    expect(await db.select().from(generatorUserAssignments)).toMatchObject([
      { userId: IDS.admin, generatorId: IDS.generator }
    ])
  })

  it('delete: a membership row of the admin keeps their own assignments', async () => {
    const db = fixture.testDb.db
    await seedAssignment(db, IDS.admin)
    const id = crypto.randomUUID()
    await db
      .insert(organizationMembers)
      .values({ id, organizationId: IDS.org, userId: IDS.admin })

    expect(
      await handleOrganizationMembers(fixture.makeCtx({ op: 'delete', id }))
    ).toEqual({ ok: true })
    expect(await db.select().from(generatorUserAssignments)).toMatchObject([
      { userId: IDS.admin }
    ])
  })

  it('delete: admin removes member with no assignments', async () => {
    const result = await handleOrganizationMembers(
      fixture.makeCtx({ op: 'delete', id: IDS.membership })
    )
    expect(result.ok).toBe(true)
    const member = await fixture.testDb.db.query.organizationMembers.findFirst({
      where: eq(organizationMembers.id, IDS.membership)
    })
    expect(member).toBeUndefined()
  })

  it('delete: member leaves on own (transfers assignments to org admin)', async () => {
    await seedAssignment(fixture.testDb.db, IDS.member)

    const result = await handleOrganizationMembers(
      fixture.makeCtx({
        op: 'delete',
        id: IDS.membership,
        userId: IDS.member,
        userEmail: 'member@test.com'
      })
    )
    expect(result.ok).toBe(true)

    const adminAssignment =
      await fixture.testDb.db.query.generatorUserAssignments.findFirst({
        where: eq(generatorUserAssignments.userId, IDS.admin)
      })
    expect(adminAssignment).toBeDefined()
  })

  it('delete: accepts a retry when the first upload removes the membership meanwhile', async () => {
    await seedAssignment(fixture.testDb.db, IDS.member)
    const makeLeaveCtx = () =>
      fixture.makeCtx({
        op: 'delete',
        id: IDS.membership,
        userId: IDS.member,
        userEmail: 'member@test.com'
      })
    const retry = makeLeaveCtx()
    const { leaveOrganization } = retry.checks.members
    jest
      .spyOn(retry.checks.members, 'leaveOrganization')
      .mockImplementation(async args => {
        expect(await handleOrganizationMembers(makeLeaveCtx())).toEqual({
          ok: true
        })
        return leaveOrganization(args)
      })

    expect(await handleOrganizationMembers(retry)).toEqual({ ok: true })
    const db = fixture.testDb.db
    expect(await db.select().from(organizationMembers)).toHaveLength(0)
    expect(await db.select().from(generatorUserAssignments)).toMatchObject([
      { userId: IDS.admin }
    ])
  })

  it('delete: already deleted returns ok', async () => {
    const result = await handleOrganizationMembers(
      fixture.makeCtx({ op: 'delete', id: crypto.randomUUID() })
    )
    expect(result.ok).toBe(true)
  })

  it('rejects outsider delete and leaves the membership intact', async () => {
    const result = await handleOrganizationMembers(
      fixture.makeCtx({
        op: 'delete',
        id: IDS.membership,
        userId: IDS.outsider
      })
    )
    expect(result.ok).toBe(false)

    const row = await fixture.testDb.db.query.organizationMembers.findFirst({
      where: eq(organizationMembers.id, IDS.membership)
    })
    expect(row).toBeDefined()
  })

  it('invalid op (update) denied', async () => {
    const result = await handleOrganizationMembers(
      fixture.makeCtx({ op: 'update' })
    )
    expect(result.ok).toBe(false)
  })
})
