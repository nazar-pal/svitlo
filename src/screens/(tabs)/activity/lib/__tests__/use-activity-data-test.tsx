import { act, renderHook } from '@testing-library/react-native'
import React from 'react'

import { generatorSessions } from '@/data/client/db-schema/generators'
import {
  IDS,
  seedBaseScenario,
  seedGenerator
} from '@/data/client/mutations/__tests__/seed'
import {
  closeDatabase,
  createTestDatabase,
  resetDatabase
} from '@/data/client/mutations/__tests__/test-db'

let mockTestDb: Awaited<ReturnType<typeof createTestDatabase>>

// `@powersync/react-native` loads native modules, but it re-exports this hook.
jest.mock('@powersync/react-native', () => ({
  useQuery: jest.requireActual('@powersync/react').useQuery
}))
jest.mock('@/lib/powersync/database', () => ({
  get db() {
    return mockTestDb.db
  }
}))
jest.mock('@/lib/powersync', () =>
  jest.requireActual('@/lib/powersync/differential')
)
jest.mock('@/lib/organization/use-user-orgs', () => ({
  useUserOrgs: () => ({ isOrgsLoading: false })
}))
const mockScope = {
  userOrgs: [],
  admin: true,
  userId: 'user-1',
  availableGenerators: [],
  effectiveScope: 'org',
  visibleGeneratorIds: new Set(['gen-1']),
  setGeneratorScope: jest.fn()
}
jest.mock('@/lib/generator/use-generator-scope', () => ({
  useGeneratorScope: () => mockScope
}))

const { PowerSyncContext } = jest.requireActual('@powersync/react')
// Not exported by the package, hence the file path.
const { CustomQuery } = jest.requireActual(
  '../../../../../../node_modules/@powersync/shared-internals/lib/client/CustomQuery.js'
)
const {
  useActivityData
}: typeof import('../use-activity-data') = require('../use-activity-data')

/** Runs the SDK's real watched queries; `notifyWrite` stands in for a write. */
function fakePowerSync() {
  const onChangeHandlers = new Set<() => Promise<void>>()
  const powersync = {
    registerListener: () => () => {},
    waitForReady: async () => {},
    resolveTables: async () => ['generator_sessions'],
    logger: { log: () => {} },
    onChangeWithCallback: (
      { onChange }: { onChange: () => Promise<void> },
      { signal }: { signal: AbortSignal }
    ) => {
      onChangeHandlers.add(onChange)
      signal.addEventListener('abort', () => onChangeHandlers.delete(onChange))
      void onChange()
    },
    customQuery: (query: unknown) => new CustomQuery({ db: powersync, query })
  }
  return {
    powersync,
    notifyWrite: () =>
      act(async () => {
        for (const onChange of onChangeHandlers) await onChange()
      })
  }
}

beforeAll(async () => {
  mockTestDb = await createTestDatabase()
})
beforeEach(() => {
  resetDatabase(mockTestDb.sqlite)
  seedBaseScenario(mockTestDb.db)
  seedGenerator(mockTestDb.db)
  mockScope.visibleGeneratorIds = new Set([IDS.generator])
})
afterAll(() => closeDatabase(mockTestDb.sqlite))

it('rebuilds the list only for writes that change its rows', async () => {
  const session = {
    generatorId: IDS.generator,
    startedByUserId: IDS.adminUser,
    startedAt: '2026-01-15T10:00:00Z',
    stoppedAt: '2026-01-15T12:00:00Z'
  }
  mockTestDb.db
    .insert(generatorSessions)
    .values({ ...session, id: 'run-1' })
    .run()
  const { powersync, notifyWrite } = fakePowerSync()
  let renders = 0
  const { result } = await renderHook(
    () => {
      renders++
      return useActivityData('all')
    },
    {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <PowerSyncContext.Provider value={powersync}>
          {children}
        </PowerSyncContext.Provider>
      )
    }
  )
  await act(async () => {})
  expect(result.current.items).toHaveLength(1)
  const before = renders

  await notifyWrite()
  expect(renders).toBe(before)

  mockTestDb.db
    .insert(generatorSessions)
    .values({ ...session, id: 'run-2' })
    .run()
  await notifyWrite()
  expect(result.current.items).toHaveLength(2)
})
