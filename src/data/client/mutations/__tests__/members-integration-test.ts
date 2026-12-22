import { and, eq, sql } from 'drizzle-orm'

import {
  generators,
  generatorUserAssignments
} from '@/data/client/db-schema/generators'
import { organizationMembers } from '@/data/client/db-schema/organizations'

import { setupMutationHarness } from './harness'
import { IDS, seedBaseScenario, seedGenerator, seedAssignment } from './seed'

const h = setupMutationHarness()
const { removeMember, leaveOrganization } = h.mutations.members

beforeEach(() => {
  seedBaseScenario(h.db)
  seedGenerator(h.db)
})

function seedGeneratorAssignedToMember(id: string, organizationId: string) {
  h.db
    .insert(generators)
    .values({
      id,
      organizationId,
      title: 'Hyundai HY3000',
      model: 'HY3000',
      maxConsecutiveRunHours: 8,
      requiredRestHours: 4,
      runWarningThresholdPct: 80,
      createdAt: '2026-01-15T12:00:00Z'
    })
    .run()
  h.db
    .insert(generatorUserAssignments)
    .values({
      id: `assign-${id}`,
      generatorId: id,
      userId: IDS.memberUser,
      assignedAt: '2026-01-15T12:00:00Z'
    })
    .run()
}

// Logs writes from here on, so call it after seeding.
function startWriteLog() {
  h.db.run(sql`CREATE TEMP TABLE IF NOT EXISTS write_log (entry TEXT)`)
  h.db.run(sql`DELETE FROM write_log`)
  for (const table of ['organization_members', 'generator_user_assignments'])
    for (const op of ['INSERT', 'DELETE'])
      h.db.run(
        sql.raw(
          `CREATE TEMP TRIGGER IF NOT EXISTS log_${table}_${op} AFTER ${op} ON main.${table}
           BEGIN INSERT INTO write_log VALUES ('${op} ${table}'); END`
        )
      )
}

// ── removeMember ────────────────────────────────────────────────────────────

describe('removeMember', () => {
  it('admin removes a member and deletes membership', async () => {
    const result = await removeMember(IDS.adminUser, IDS.membership)
    expect(result.ok).toBe(true)

    const [row] = h.db
      .select()
      .from(organizationMembers)
      .where(eq(organizationMembers.id, IDS.membership))
      .all()
    expect(row).toBeUndefined()
  })

  it('reassigns member generator assignments to admin', async () => {
    seedAssignment(h.db) // memberUser assigned to generator
    const result = await removeMember(IDS.adminUser, IDS.membership)
    expect(result.ok).toBe(true)

    // Member assignment deleted
    const [memberAssignment] = h.db
      .select()
      .from(generatorUserAssignments)
      .where(eq(generatorUserAssignments.userId, IDS.memberUser))
      .all()
    expect(memberAssignment).toBeUndefined()

    // Admin now assigned to generator
    const [adminAssignment] = h.db
      .select()
      .from(generatorUserAssignments)
      .where(
        and(
          eq(generatorUserAssignments.userId, IDS.adminUser),
          eq(generatorUserAssignments.generatorId, IDS.generator)
        )
      )
      .all()
    expect(adminAssignment).toBeDefined()
  })

  it('does not create duplicate admin assignment if admin already assigned', async () => {
    // Assign both member and admin to the generator
    seedAssignment(h.db) // memberUser
    h.db
      .insert(generatorUserAssignments)
      .values({
        id: 'assign-admin',
        generatorId: IDS.generator,
        userId: IDS.adminUser,
        assignedAt: '2026-01-15T12:00:00Z'
      })
      .run()

    const result = await removeMember(IDS.adminUser, IDS.membership)
    expect(result.ok).toBe(true)

    // Should be exactly 1 assignment for admin (no duplicate)
    const adminAssignments = h.db
      .select()
      .from(generatorUserAssignments)
      .where(
        and(
          eq(generatorUserAssignments.userId, IDS.adminUser),
          eq(generatorUserAssignments.generatorId, IDS.generator)
        )
      )
      .all()
    expect(adminAssignments).toHaveLength(1)
  })

  it('hands every assignment to the admin before deleting the membership', async () => {
    seedAssignment(h.db)
    seedGeneratorAssignedToMember('gen-2', IDS.org)
    h.setNow(new Date('2026-02-01T09:00:00Z'))
    startWriteLog()

    const result = await removeMember(IDS.adminUser, IDS.membership)

    expect(result.ok).toBe(true)
    expect(h.db.all(sql`SELECT entry FROM write_log`)).toEqual([
      { entry: 'DELETE generator_user_assignments' },
      { entry: 'INSERT generator_user_assignments' },
      { entry: 'DELETE generator_user_assignments' },
      { entry: 'INSERT generator_user_assignments' },
      { entry: 'DELETE organization_members' }
    ])
    expect(
      h.db
        .select({
          generatorId: generatorUserAssignments.generatorId,
          userId: generatorUserAssignments.userId,
          assignedAt: generatorUserAssignments.assignedAt
        })
        .from(generatorUserAssignments)
        .orderBy(generatorUserAssignments.generatorId)
        .all()
    ).toEqual([
      {
        generatorId: IDS.generator,
        userId: IDS.adminUser,
        assignedAt: '2026-02-01T09:00:00.000Z'
      },
      {
        generatorId: 'gen-2',
        userId: IDS.adminUser,
        assignedAt: '2026-02-01T09:00:00.000Z'
      }
    ])
  })

  it('keeps assignments in other organizations', async () => {
    seedGeneratorAssignedToMember('gen-elsewhere', 'another-org')

    const result = await removeMember(IDS.adminUser, IDS.membership)

    expect(result.ok).toBe(true)
    expect(h.db.select().from(generatorUserAssignments).all()).toMatchObject([
      { generatorId: 'gen-elsewhere', userId: IDS.memberUser }
    ])
  })

  it('fails when member does not exist', async () => {
    const result = await removeMember(IDS.adminUser, 'nonexistent')
    expect(result.ok).toBe(false)
  })

  it('rejects non-admin and leaves the membership intact', async () => {
    const result = await removeMember(IDS.memberUser, IDS.membership)
    expect(result.ok).toBe(false)

    const [row] = h.db
      .select()
      .from(organizationMembers)
      .where(eq(organizationMembers.id, IDS.membership))
      .all()
    expect(row).toBeDefined()
  })
})

// ── leaveOrganization ───────────────────────────────────────────────────────

describe('leaveOrganization', () => {
  it('member leaves and membership is deleted', async () => {
    const result = await leaveOrganization(IDS.memberUser, IDS.org)
    expect(result.ok).toBe(true)

    const [row] = h.db
      .select()
      .from(organizationMembers)
      .where(
        and(
          eq(organizationMembers.userId, IDS.memberUser),
          eq(organizationMembers.organizationId, IDS.org)
        )
      )
      .all()
    expect(row).toBeUndefined()
  })

  // The server refuses a member's assignment writes, and transfers the
  // assignments itself when it applies the membership delete. So the leave may
  // queue nothing before that delete and must not insert for the admin.
  it('queues the membership delete first, then only own assignment deletes', async () => {
    seedAssignment(h.db)
    startWriteLog()

    const result = await leaveOrganization(IDS.memberUser, IDS.org)

    expect(result.ok).toBe(true)
    expect(h.db.all(sql`SELECT entry FROM write_log`)).toEqual([
      { entry: 'DELETE organization_members' },
      { entry: 'DELETE generator_user_assignments' }
    ])
    expect(h.db.select().from(generatorUserAssignments).all()).toEqual([])
  })

  it('keeps assignments in other organizations', async () => {
    h.db
      .insert(generatorUserAssignments)
      .values({
        id: 'elsewhere',
        generatorId: 'generator-of-another-org',
        userId: IDS.memberUser,
        assignedAt: '2026-01-15T12:00:00Z'
      })
      .run()

    await leaveOrganization(IDS.memberUser, IDS.org)

    expect(h.db.select().from(generatorUserAssignments).all()).toHaveLength(1)
  })

  it('fails when admin tries to leave', async () => {
    const result = await leaveOrganization(IDS.adminUser, IDS.org)
    expect(result.ok).toBe(false)
  })

  it('fails when user is not a member', async () => {
    const result = await leaveOrganization(IDS.outsiderUser, IDS.org)
    expect(result.ok).toBe(false)
  })
})
