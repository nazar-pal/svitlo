import { asc, eq } from 'drizzle-orm'

import {
  generators,
  generatorSessions,
  generatorUserAssignments
} from '@/data/client/db-schema/generators'
import {
  maintenanceRecords,
  maintenanceTemplates
} from '@/data/client/db-schema/maintenance'

import { createGeneratorMutations } from '../generators'
import { setupMutationHarness } from './harness'
import {
  IDS,
  seedBaseScenario,
  seedGenerator,
  seedAssignment,
  seedActiveSession,
  seedMaintenanceTemplate,
  seedMaintenanceRecord
} from './seed'

const h = setupMutationHarness()
const { updateGenerator, createGeneratorWithMaintenance, deleteGenerator } =
  h.mutations.generators

beforeEach(() => {
  seedBaseScenario(h.db)
  seedGenerator(h.db)
})

// ── updateGenerator ──────────────────���──────────────────────────────────────

describe('updateGenerator', () => {
  it('admin updates generator fields', async () => {
    const result = await updateGenerator(IDS.adminUser, IDS.generator, {
      title: 'Updated Title',
      model: 'EU7000is'
    })
    expect(result.ok).toBe(true)

    const [gen] = h.db
      .select()
      .from(generators)
      .where(eq(generators.id, IDS.generator))
      .all()
    expect(gen.title).toBe('Updated Title')
    expect(gen.model).toBe('EU7000is')
  })

  // Behavior change: previously a missing row silently no-opped. The shared
  // lifecycle checks now return a structured `GENERATOR_NOT_FOUND` so the
  // UI can surface it.
  it('fails for nonexistent generator with GENERATOR_NOT_FOUND', async () => {
    const result = await updateGenerator(IDS.adminUser, 'nonexistent', {
      title: 'Test'
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('GENERATOR_NOT_FOUND')
  })

  it('rejects a non-admin member and leaves the row unchanged', async () => {
    const result = await updateGenerator(IDS.memberUser, IDS.generator, {
      title: 'Hijacked'
    })
    expect(result.ok).toBe(false)
    if (!result.ok)
      expect(result.error.code).toBe('ONLY_ADMIN_CAN_UPDATE_GENERATORS')

    const [gen] = h.db
      .select()
      .from(generators)
      .where(eq(generators.id, IDS.generator))
      .all()
    expect(gen.title).not.toBe('Hijacked')
  })
})

// ── createGeneratorWithMaintenance ───────���──────────────────────────────────

describe('createGeneratorWithMaintenance', () => {
  it('admin creates generator with maintenance templates', async () => {
    const result = await createGeneratorWithMaintenance(
      IDS.adminUser,
      {
        organizationId: IDS.org,
        title: 'New Gen',
        model: 'Yamaha EF2000iS',
        maxConsecutiveRunHours: 10,
        requiredRestHours: 2,
        runWarningThresholdPct: 80
      },
      [
        {
          taskName: 'Oil Change',
          triggerType: 'hours',
          triggerHoursInterval: 100
        },
        {
          taskName: 'Air Filter',
          triggerType: 'calendar',
          triggerCalendarDays: 90
        }
      ]
    )
    expect(result.ok).toBe(true)

    // Generator inserted
    const gens = h.db
      .select()
      .from(generators)
      .where(eq(generators.title, 'New Gen'))
      .all()
    expect(gens).toHaveLength(1)

    // Both templates inserted
    const templates = h.db
      .select()
      .from(maintenanceTemplates)
      .where(eq(maintenanceTemplates.generatorId, gens[0].id))
      .all()
    expect(templates).toHaveLength(2)
  })

  it('keeps the tasks in the order they were given', async () => {
    // The harness hands out ascending ids, which are in order without a sort.
    let nextId = 99
    const mutations = createGeneratorMutations({
      ...h.ctx,
      newId: () => `id-${nextId--}`
    })
    const taskNames = Array.from({ length: 8 }, (_, index) => `Task ${index}`)
    const result = await mutations.createGeneratorWithMaintenance(
      IDS.adminUser,
      {
        organizationId: IDS.org,
        title: 'New Gen',
        model: 'Yamaha EF2000iS',
        maxConsecutiveRunHours: 10,
        requiredRestHours: 2,
        runWarningThresholdPct: 80
      },
      taskNames.map(taskName => ({
        taskName,
        triggerType: 'hours',
        triggerHoursInterval: 100
      }))
    )
    expect(result.ok).toBe(true)

    // The order of `getMaintenanceTemplates`.
    const templates = h.db
      .select()
      .from(maintenanceTemplates)
      .orderBy(
        asc(maintenanceTemplates.createdAt),
        asc(maintenanceTemplates.id)
      )
      .all()
    expect(templates.map(template => template.taskName)).toEqual(taskNames)
  })

  it('admin creates generator with no maintenance templates', async () => {
    const result = await createGeneratorWithMaintenance(
      IDS.adminUser,
      {
        organizationId: IDS.org,
        title: 'Bare Gen',
        model: 'Honda EU3000iS',
        maxConsecutiveRunHours: 8,
        requiredRestHours: 4,
        runWarningThresholdPct: 80
      },
      []
    )
    expect(result.ok).toBe(true)

    const gens = h.db
      .select()
      .from(generators)
      .where(eq(generators.title, 'Bare Gen'))
      .all()
    expect(gens).toHaveLength(1)
  })

  it('rejects a non-admin member and inserts nothing', async () => {
    const result = await createGeneratorWithMaintenance(
      IDS.memberUser,
      {
        organizationId: IDS.org,
        title: 'Member Gen',
        model: 'Test',
        maxConsecutiveRunHours: 8,
        requiredRestHours: 4,
        runWarningThresholdPct: 80
      },
      []
    )
    expect(result.ok).toBe(false)
    if (!result.ok)
      expect(result.error.code).toBe('ONLY_ADMIN_CAN_CREATE_GENERATORS')

    const gens = h.db
      .select()
      .from(generators)
      .where(eq(generators.title, 'Member Gen'))
      .all()
    expect(gens).toHaveLength(0)
  })

  it('fails with invalid maintenance template input', async () => {
    const result = await createGeneratorWithMaintenance(
      IDS.adminUser,
      {
        organizationId: IDS.org,
        title: 'Good Gen',
        model: 'Test',
        maxConsecutiveRunHours: 8,
        requiredRestHours: 4,
        runWarningThresholdPct: 80
      },
      [
        {
          taskName: 'Oil Change',
          triggerType: 'hours'
          // missing triggerHoursInterval
        }
      ]
    )
    expect(result.ok).toBe(false)

    // Generator should NOT have been created (validation before transaction)
    const gens = h.db
      .select()
      .from(generators)
      .where(eq(generators.title, 'Good Gen'))
      .all()
    expect(gens).toHaveLength(0)
  })

  it('trims template taskName on insert', async () => {
    const result = await createGeneratorWithMaintenance(
      IDS.adminUser,
      {
        organizationId: IDS.org,
        title: 'Trim Gen',
        model: 'Test',
        maxConsecutiveRunHours: 8,
        requiredRestHours: 4,
        runWarningThresholdPct: 80
      },
      [
        {
          taskName: '  Oil Change  ',
          triggerType: 'hours',
          triggerHoursInterval: 100
        }
      ]
    )
    expect(result.ok).toBe(true)

    const [gen] = h.db
      .select()
      .from(generators)
      .where(eq(generators.title, 'Trim Gen'))
      .all()
    const [template] = h.db
      .select()
      .from(maintenanceTemplates)
      .where(eq(maintenanceTemplates.generatorId, gen.id))
      .all()
    expect(template.taskName).toBe('Oil Change')
  })

  it('includes template taskName in validation error', async () => {
    const result = await createGeneratorWithMaintenance(
      IDS.adminUser,
      {
        organizationId: IDS.org,
        title: 'Good Gen',
        model: 'Test',
        maxConsecutiveRunHours: 8,
        requiredRestHours: 4,
        runWarningThresholdPct: 80
      },
      [
        {
          taskName: 'Air Filter',
          triggerType: 'hours'
          // missing triggerHoursInterval
        }
      ]
    )
    expect(result.ok).toBe(false)
    if (!result.ok)
      expect(result.error).toEqual({
        code: 'MAINTENANCE_TASK_VALIDATION_FAILED',
        params: { taskName: 'Air Filter' }
      })
  })

  it('stores every field of the given tasks', async () => {
    const oneTimeTask = {
      taskName: 'Break-in oil change',
      description: 'Drain while warm',
      triggerType: 'whichever_first',
      triggerHoursInterval: 20,
      triggerCalendarDays: 30
    } as const
    const result = await createGeneratorWithMaintenance(
      IDS.adminUser,
      {
        organizationId: IDS.org,
        title: 'New Gen',
        model: 'Test',
        maxConsecutiveRunHours: 8,
        requiredRestHours: 4
      },
      [{ ...oneTimeTask, isOneTime: true }]
    )
    expect(result.ok).toBe(true)
    expect(h.db.select().from(maintenanceTemplates).all()).toMatchObject([
      { ...oneTimeTask, isOneTime: 1 }
    ])
  })
})

// ── deleteGenerator ─────────────────────────────────────────────────────────

describe('deleteGenerator', () => {
  it('admin deletes a generator', async () => {
    const result = await deleteGenerator(IDS.adminUser, IDS.generator)
    expect(result.ok).toBe(true)

    const [row] = h.db
      .select()
      .from(generators)
      .where(eq(generators.id, IDS.generator))
      .all()
    expect(row).toBeUndefined()
  })

  // SQLite has no FK cascade client-side, so deleteGenerator must walk the
  // cascade itself (mirroring deleteOrganization). Seed every child the
  // server FK-cascades and assert the delete leaves no orphans.
  it('admin deletes a generator and all related data is cascaded', async () => {
    seedAssignment(h.db)
    seedActiveSession(h.db)
    seedMaintenanceTemplate(h.db)
    seedMaintenanceRecord(h.db)

    const result = await deleteGenerator(IDS.adminUser, IDS.generator)
    expect(result.ok).toBe(true)

    const [row] = h.db
      .select()
      .from(generators)
      .where(eq(generators.id, IDS.generator))
      .all()
    expect(row).toBeUndefined()

    expect(
      h.db
        .select()
        .from(generatorUserAssignments)
        .where(eq(generatorUserAssignments.generatorId, IDS.generator))
        .all()
    ).toHaveLength(0)

    expect(
      h.db
        .select()
        .from(generatorSessions)
        .where(eq(generatorSessions.generatorId, IDS.generator))
        .all()
    ).toHaveLength(0)

    expect(
      h.db
        .select()
        .from(maintenanceTemplates)
        .where(eq(maintenanceTemplates.generatorId, IDS.generator))
        .all()
    ).toHaveLength(0)

    expect(
      h.db
        .select()
        .from(maintenanceRecords)
        .where(eq(maintenanceRecords.generatorId, IDS.generator))
        .all()
    ).toHaveLength(0)
  })

  // Same behavior change as updateGenerator: missing rows now surface a
  // structured code instead of silently no-opping.
  it('fails for nonexistent generator with GENERATOR_NOT_FOUND', async () => {
    const result = await deleteGenerator(IDS.adminUser, 'nonexistent')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('GENERATOR_NOT_FOUND')
  })

  it('rejects a non-admin member and leaves the row intact', async () => {
    const result = await deleteGenerator(IDS.memberUser, IDS.generator)
    expect(result.ok).toBe(false)
    if (!result.ok)
      expect(result.error.code).toBe('ONLY_ADMIN_CAN_DELETE_GENERATORS')

    const rows = h.db
      .select()
      .from(generators)
      .where(eq(generators.id, IDS.generator))
      .all()
    expect(rows).toHaveLength(1)
  })
})
