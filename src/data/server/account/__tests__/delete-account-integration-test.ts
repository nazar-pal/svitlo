import { eq } from 'drizzle-orm'

import { setupServerHandlersFixture } from '@/data/server/api/routers/powersync/__tests__/handlers/fixture'
import {
  IDS,
  seedAssignment,
  seedInvitation,
  seedRecord,
  seedSession,
  seedTemplate
} from '@/data/server/api/routers/powersync/__tests__/seed-server'
import {
  account,
  generators,
  generatorSessions,
  generatorUserAssignments,
  invitations,
  maintenanceRecords,
  organizationMembers,
  organizations,
  session,
  user
} from '@/data/server/db-schema'

import { deleteAccount } from '../delete-account'

const fixture = setupServerHandlersFixture()

async function seedCredentials(userId: string) {
  const now = new Date()
  const { db } = fixture.testDb
  await db.insert(session).values({
    id: `session-${userId}`,
    token: `token-${userId}`,
    userId,
    expiresAt: new Date(now.getTime() + 1000),
    updatedAt: now
  })
  await db.insert(account).values({
    id: `account-${userId}`,
    accountId: userId,
    providerId: 'apple',
    userId,
    updatedAt: now
  })
}

const findUser = (id: string) =>
  fixture.testDb.db.query.user.findFirst({ where: eq(user.id, id) })

describe('deleteAccount', () => {
  // Starting the in-memory Postgres is slow on a busy machine.
  jest.setTimeout(30_000)

  beforeAll(() => Reflect.set(globalThis, '__DEV__', false))

  it('removes a member but keeps their runs and records under an anonymous author', async () => {
    const { db } = fixture.testDb
    await seedAssignment(db)
    await seedSession(db, IDS.member, {
      stoppedAt: new Date('2026-01-15T13:00:00Z')
    })
    await seedTemplate(db)
    await seedRecord(db, IDS.member)
    await seedInvitation(db, 'Member@Test.com')
    await seedCredentials(IDS.member)
    await seedCredentials(IDS.admin)

    await deleteAccount(fixture.makeCtx().db, IDS.member)

    expect(await findUser(IDS.member)).toMatchObject({
      name: 'Deleted user',
      email: `deleted-${IDS.member}@deleted.invalid`,
      emailVerified: false,
      image: null
    })
    expect(await db.select().from(organizationMembers)).toEqual([])
    expect(await db.select().from(generatorUserAssignments)).toEqual([])
    expect(await db.select().from(invitations)).toEqual([])
    const [run] = await db.select().from(generatorSessions)
    expect(run.startedByUserId).toBe(IDS.member)
    const [record] = await db.select().from(maintenanceRecords)
    expect(record.performedByUserId).toBe(IDS.member)
    expect((await db.select().from(session)).map(s => s.userId)).toEqual([
      IDS.admin
    ])
    expect((await db.select().from(account)).map(a => a.userId)).toEqual([
      IDS.admin
    ])
    expect(await db.select().from(organizations)).toHaveLength(1)
  })

  it('deletes the organizations the user administers with everything inside', async () => {
    const { db } = fixture.testDb
    await seedAssignment(db)
    await seedSession(db, IDS.member)
    await seedTemplate(db)
    await seedRecord(db, IDS.member)
    await seedInvitation(db)

    await deleteAccount(fixture.makeCtx().db, IDS.admin)

    for (const table of [
      organizations,
      organizationMembers,
      invitations,
      generators,
      generatorSessions,
      maintenanceRecords
    ])
      expect(await db.select().from(table)).toEqual([])
    expect(await findUser(IDS.member)).toMatchObject({ name: 'Member' })
  })

  it('keeps invitations to an address the user never verified', async () => {
    const { db } = fixture.testDb
    await seedInvitation(db, 'outsider@test.com')
    await db
      .update(user)
      .set({ emailVerified: false })
      .where(eq(user.id, IDS.outsider))
    // Version 1.0.7 linked invitations to any account with the same address.
    await db.update(invitations).set({ inviteeUserId: IDS.outsider })

    await deleteAccount(fixture.makeCtx().db, IDS.outsider)

    expect(await db.select().from(invitations)).toHaveLength(1)
  })

  it('leaves the assignments and memberships of other people alone', async () => {
    const { db } = fixture.testDb
    await seedAssignment(db)

    await deleteAccount(fixture.makeCtx().db, IDS.outsider)

    expect(await db.select().from(generatorUserAssignments)).toHaveLength(1)
    expect(await db.select().from(organizationMembers)).toHaveLength(1)
  })

  it('removes the profile picture', async () => {
    const { db } = fixture.testDb
    await db
      .update(user)
      .set({ image: 'https://example.com/me.jpg' })
      .where(eq(user.id, IDS.member))

    await deleteAccount(fixture.makeCtx().db, IDS.member)

    expect((await findUser(IDS.member))?.image).toBeNull()
  })

  it('changes nothing when one of the steps fails', async () => {
    const { db } = fixture.testDb
    await db.execute(
      `ALTER TABLE "user" ADD CONSTRAINT refuse_tombstones CHECK (name <> 'Deleted user')`
    )

    await expect(
      deleteAccount(fixture.makeCtx().db, IDS.admin)
    ).rejects.toThrow()
    await db.execute(`ALTER TABLE "user" DROP CONSTRAINT refuse_tombstones`)

    expect(await db.select().from(organizations)).toHaveLength(1)
    expect(await findUser(IDS.admin)).toMatchObject({ name: 'Admin' })
  })

  it('can be repeated after it already succeeded', async () => {
    await deleteAccount(fixture.makeCtx().db, IDS.member)
    await deleteAccount(fixture.makeCtx().db, IDS.member)

    expect(await findUser(IDS.member)).toMatchObject({ name: 'Deleted user' })
  })
})
