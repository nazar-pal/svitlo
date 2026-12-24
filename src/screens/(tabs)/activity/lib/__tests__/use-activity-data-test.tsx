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
import { fakePowerSync } from '@/lib/hooks/__tests__/fake-powersync'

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
const mockScope = {
  userOrgs: [],
  isOrgsLoading: false,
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
const {
  useActivityData
}: typeof import('../use-activity-data') = require('../use-activity-data')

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
  const { powersync, notifyWrite } = fakePowerSync('generator_sessions')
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

it.each([
  {
    viewer: 'a member',
    scope: { admin: false, userId: IDS.memberUser },
    editable: ['member-run']
  },
  {
    viewer: 'an org admin',
    scope: { admin: true, userId: IDS.adminUser },
    editable: ['member-run', 'admin-run']
  }
])('lets $viewer edit only the runs they may modify', async testCase => {
  Object.assign(mockScope, testCase.scope)
  mockTestDb.db
    .insert(generatorSessions)
    .values([
      {
        id: 'admin-run',
        generatorId: IDS.generator,
        startedByUserId: IDS.adminUser,
        startedAt: '2026-01-15T10:00:00Z',
        stoppedAt: '2026-01-15T12:00:00Z'
      },
      {
        id: 'member-run',
        generatorId: IDS.generator,
        startedByUserId: IDS.memberUser,
        startedAt: '2026-01-16T10:00:00Z',
        stoppedAt: '2026-01-16T12:00:00Z'
      }
    ])
    .run()
  const { powersync } = fakePowerSync('generator_sessions')
  const { result } = await renderHook(() => useActivityData('all'), {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <PowerSyncContext.Provider value={powersync}>
        {children}
      </PowerSyncContext.Provider>
    )
  })
  await act(async () => {})

  expect(result.current.items).toHaveLength(2)
  expect(
    result.current.items.filter(item => item.canEdit).map(item => item.id)
  ).toEqual(testCase.editable)
})
