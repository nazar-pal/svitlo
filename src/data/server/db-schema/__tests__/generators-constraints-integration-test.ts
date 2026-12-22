import {
  generators,
  generatorSessions
} from '@/data/server/db-schema/generators'

import {
  IDS,
  seedBaseScenario
} from '../../api/routers/powersync/__tests__/seed-server'
import {
  closeServerDatabase,
  createTestServerDatabase,
  resetServerDatabase
} from '../../api/routers/powersync/__tests__/test-server-db'

// These tests assert the Postgres CHECK constraints on the `generators` and
// `generator_sessions` tables directly, bypassing the sync handlers. They guard
// the defense-in-depth layer: even if a future code path writes a row without
// going through its handler, the DB refuses invalid values.

let testDb: Awaited<ReturnType<typeof createTestServerDatabase>>

beforeAll(async () => {
  testDb = await createTestServerDatabase()
})

beforeEach(async () => {
  await resetServerDatabase()
  await seedBaseScenario(testDb.db)
})

afterAll(async () => {
  await closeServerDatabase()
})

function insertGenerator(
  overrides: Partial<typeof generators.$inferInsert> = {}
) {
  return testDb.db.insert(generators).values({
    organizationId: IDS.org,
    title: 'Gen',
    model: 'Honda',
    maxConsecutiveRunHours: 8,
    requiredRestHours: 4,
    runWarningThresholdPct: 80,
    ...overrides
  })
}

describe('generators CHECK constraints', () => {
  it('rejects empty title', async () => {
    await expect(insertGenerator({ title: '   ' })).rejects.toThrow()
  })

  it('rejects non-positive max_consecutive_run_hours', async () => {
    await expect(
      insertGenerator({ maxConsecutiveRunHours: 0 })
    ).rejects.toThrow()
  })

  it('rejects non-positive required_rest_hours', async () => {
    await expect(insertGenerator({ requiredRestHours: 0 })).rejects.toThrow()
  })

  it('rejects warning threshold of 0', async () => {
    await expect(
      insertGenerator({ runWarningThresholdPct: 0 })
    ).rejects.toThrow()
  })

  it('rejects warning threshold above 100', async () => {
    await expect(
      insertGenerator({ runWarningThresholdPct: 101 })
    ).rejects.toThrow()
  })
})

describe('generator_sessions CHECK constraints', () => {
  const startedAt = new Date('2026-01-15T12:00:00Z')

  const insertRun = (stoppedAt: Date) =>
    testDb.db.insert(generatorSessions).values({
      generatorId: IDS.generator,
      startedByUserId: IDS.admin,
      stoppedByUserId: IDS.admin,
      startedAt,
      stoppedAt
    })

  it('rejects a stop before the start', async () => {
    await expect(
      insertRun(new Date(startedAt.getTime() - 1))
    ).rejects.toMatchObject({
      cause: { constraint: 'chk_generator_sessions_stop_after_start' }
    })
  })

  it('accepts a zero-length run, which the session handler stores', async () => {
    await expect(insertRun(startedAt)).resolves.toBeDefined()
  })
})
