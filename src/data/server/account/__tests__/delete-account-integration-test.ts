import { eq } from 'drizzle-orm'

import type { db as serverDb } from '@/data/server'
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

// PGlite's driver has no `batch`; neon-http runs one as a single transaction.
// `transaction` throws, as it does on neon-http.
function neonLikeDb(): typeof serverDb {
  const { db, client } = fixture.testDb
  const overrides: Record<PropertyKey, unknown> = {
    batch: async (queries: PromiseLike<unknown>[]) => {
      await client.exec('BEGIN')
      try {
        for (const query of queries) await query
        await client.exec('COMMIT')
      } catch (error) {
        await client.exec('ROLLBACK')
        throw error
      }
    },
    transaction: () => {
      throw new Error('No transactions support in neon-http driver')
    }
  }
  return new Proxy(db as unknown as typeof serverDb, {
    get: (target, key) => overrides[key] ?? Reflect.get(target, key)
  })
}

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

    await deleteAccount(neonLikeDb(), IDS.member)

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

    await deleteAccount(neonLikeDb(), IDS.admin)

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

    await deleteAccount(neonLikeDb(), IDS.outsider)

    expect(await db.select().from(invitations)).toHaveLength(1)
  })

  it('changes nothing when one of the steps fails', async () => {
    const { db } = fixture.testDb
    await db.execute(
      `ALTER TABLE "user" ADD CONSTRAINT refuse_tombstones CHECK (name <> 'Deleted user')`
    )

    await expect(deleteAccount(neonLikeDb(), IDS.admin)).rejects.toThrow()
    await db.execute(`ALTER TABLE "user" DROP CONSTRAINT refuse_tombstones`)

    expect(await db.select().from(organizations)).toHaveLength(1)
    expect(await findUser(IDS.admin)).toMatchObject({ name: 'Admin' })
  })

  it('can be repeated after it already succeeded', async () => {
    await deleteAccount(neonLikeDb(), IDS.member)
    await deleteAccount(neonLikeDb(), IDS.member)

    expect(await findUser(IDS.member)).toMatchObject({ name: 'Deleted user' })
  })
})
