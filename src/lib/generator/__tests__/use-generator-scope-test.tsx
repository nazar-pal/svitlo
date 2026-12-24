import type Database from 'better-sqlite3'
import type { drizzle } from 'drizzle-orm/better-sqlite3'
import { act, renderHook, waitFor } from '@testing-library/react-native'

import {
  createTestDatabase,
  resetDatabase,
  closeDatabase
} from '@/data/client/mutations/__tests__/test-db'
import {
  IDS,
  seedBaseScenario,
  seedGenerator,
  seedAssignment
} from '@/data/client/mutations/__tests__/seed'
import {
  generators,
  generatorUserAssignments
} from '@/data/client/db-schema/generators'

let mockDb: ReturnType<typeof drizzle>
let mockSqlite: Database.Database

// Records the options of every query and still runs it for real.
const mockQueryOptions: unknown[] = []
jest.mock('@powersync/react-native', () => {
  const { useQuery } =
    require('@/lib/hooks/__tests__/mock-use-query').createUseQueryMock()
  return {
    useQuery: (query: unknown, _params: unknown, options: unknown) => {
      mockQueryOptions.push(options)
      return useQuery(query)
    }
  }
})

jest.mock('@/lib/powersync/database', () => ({
  get db() {
    return mockDb
  }
}))

jest.mock('@/lib/organization/use-selected-org', () => ({
  useSelectedOrg: jest.fn()
}))

jest.mock('@/lib/organization/use-user-orgs', () => ({
  useUserOrgs: jest.fn()
}))

jest.mock('@/lib/powersync', () => ({
  differential: jest.requireActual('@/lib/powersync/differential').differential,
  useLocalUserId: jest.fn()
}))

const { useSelectedOrg } = jest.requireMock<{
  useSelectedOrg: jest.Mock
}>('@/lib/organization/use-selected-org')

const { useUserOrgs } = jest.requireMock<{
  useUserOrgs: jest.Mock
}>('@/lib/organization/use-user-orgs')

const { useLocalUserId } = jest.requireMock<{
  useLocalUserId: jest.Mock
}>('@/lib/powersync')

const { useGeneratorScope } = require('../use-generator-scope')

beforeAll(async () => {
  const testDb = await createTestDatabase()
  mockDb = testDb.db
  mockSqlite = testDb.sqlite
})

beforeEach(() => {
  jest.resetAllMocks()
  resetDatabase(mockSqlite)
})

afterAll(() => {
  closeDatabase(mockSqlite)
})

function setupMocks({
  selectedOrgId = IDS.org,
  userId = IDS.adminUser,
  isAdmin = true
}: {
  selectedOrgId?: string | null
  userId?: string
  isAdmin?: boolean
} = {}) {
  useSelectedOrg.mockReturnValue({
    selectedOrgId,
    setSelectedOrgId: jest.fn()
  })

  useUserOrgs.mockReturnValue({
    userOrgs: selectedOrgId ? [{ id: selectedOrgId }] : [],
    isAdmin: (id: string | null) => isAdmin && id === selectedOrgId
  })

  useLocalUserId.mockReturnValue(userId)
}

function seedSecondGenerator() {
  mockDb
    .insert(generators)
    .values({
      id: 'gen-2',
      organizationId: IDS.org,
      title: 'Yamaha EF2000iS',
      model: 'EF2000iS',
      maxConsecutiveRunHours: 6,
      requiredRestHours: 3,
      runWarningThresholdPct: 80,
      createdAt: '2026-01-15T12:00:00Z'
    })
    .run()
}

describe('useGeneratorScope', () => {
  it('admin sees all org generators by default', async () => {
    seedBaseScenario(mockDb)
    seedGenerator(mockDb)
    setupMocks()

    const { result } = await renderHook(() => useGeneratorScope())

    await waitFor(() => {
      expect(result.current.availableGenerators).toHaveLength(1)
      expect(result.current.effectiveScope).toBe('org')
      expect(result.current.visibleGeneratorIds.has(IDS.generator)).toBe(true)
    })
  })

  it('member sees only assigned generators by default', async () => {
    seedBaseScenario(mockDb)
    seedGenerator(mockDb)
    seedAssignment(mockDb, IDS.memberUser)
    setupMocks({ userId: IDS.memberUser, isAdmin: false })

    const { result } = await renderHook(() => useGeneratorScope())

    await waitFor(() => {
      expect(result.current.availableGenerators).toHaveLength(1)
      expect(result.current.effectiveScope).toBe('my')
      expect(result.current.visibleGeneratorIds.has(IDS.generator)).toBe(true)
    })
  })

  it('member without assignments sees empty list', async () => {
    seedBaseScenario(mockDb)
    seedGenerator(mockDb)
    setupMocks({ userId: IDS.memberUser, isAdmin: false })

    const { result } = await renderHook(() => useGeneratorScope())

    await waitFor(() => {
      expect(result.current.availableGenerators).toHaveLength(0)
      expect(result.current.visibleGeneratorIds.size).toBe(0)
    })
  })

  it('no org selected returns empty', async () => {
    seedBaseScenario(mockDb)
    seedGenerator(mockDb)
    setupMocks({ selectedOrgId: null })

    const { result } = await renderHook(() => useGeneratorScope())

    await waitFor(() => {
      expect(result.current.availableGenerators).toHaveLength(0)
    })
  })

  it('admin can set scope to specific generator ID', async () => {
    seedBaseScenario(mockDb)
    seedGenerator(mockDb)
    seedSecondGenerator()
    setupMocks()

    const { result } = await renderHook(() => useGeneratorScope())

    await waitFor(() => {
      expect(result.current.availableGenerators).toHaveLength(2)
    })

    await act(() => result.current.setGeneratorScope(IDS.generator))

    await waitFor(() => {
      expect(result.current.visibleGeneratorIds.size).toBe(1)
      expect(result.current.visibleGeneratorIds.has(IDS.generator)).toBe(true)
    })
  })

  it('admin can set scope to my to see only assigned generators', async () => {
    seedBaseScenario(mockDb)
    seedGenerator(mockDb)
    seedSecondGenerator()
    mockDb
      .insert(generatorUserAssignments)
      .values({
        id: 'assign-admin',
        generatorId: IDS.generator,
        userId: IDS.adminUser,
        assignedAt: '2026-01-15T12:00:00Z'
      })
      .run()
    setupMocks()

    const { result } = await renderHook(() => useGeneratorScope())

    await waitFor(() => {
      expect(result.current.availableGenerators).toHaveLength(2)
    })

    await act(() => result.current.setGeneratorScope('my'))

    await waitFor(() => {
      expect(result.current.visibleGeneratorIds.size).toBe(1)
      expect(result.current.visibleGeneratorIds.has(IDS.generator)).toBe(true)
      expect(result.current.visibleGeneratorIds.has('gen-2')).toBe(false)
    })
  })

  it('falls back to the default scope when the filtered generator is gone', async () => {
    seedBaseScenario(mockDb)
    seedGenerator(mockDb)
    seedSecondGenerator()
    setupMocks()

    const { result } = await renderHook(() => useGeneratorScope())
    await waitFor(() => {
      expect(result.current.availableGenerators).toHaveLength(2)
    })

    await act(() => result.current.setGeneratorScope('deleted-generator'))

    expect(result.current.effectiveScope).toBe('org')
    expect(result.current.visibleGeneratorIds.has(IDS.generator)).toBe(true)
  })

  it('falls back to the default scope when one generator is left', async () => {
    seedBaseScenario(mockDb)
    seedGenerator(mockDb)
    setupMocks()

    const { result } = await renderHook(() => useGeneratorScope())
    await waitFor(() => {
      expect(result.current.availableGenerators).toHaveLength(1)
    })

    await act(() => result.current.setGeneratorScope('my'))

    expect(result.current.effectiveScope).toBe('org')
    expect(result.current.visibleGeneratorIds.has(IDS.generator)).toBe(true)
  })

  it('passes a row comparator to every query', async () => {
    setupMocks()
    mockQueryOptions.length = 0

    await renderHook(() => useGeneratorScope())

    expect(mockQueryOptions).not.toHaveLength(0)
    for (const options of mockQueryOptions)
      expect(options).toHaveProperty('rowComparator')
  })

  it('resets the filter when the organization changes', async () => {
    seedBaseScenario(mockDb)
    seedGenerator(mockDb)
    seedSecondGenerator()
    seedOtherOrg()
    setupMocks()
    const { result, rerender } = await renderHook(() => useGeneratorScope())
    await waitFor(() =>
      expect(result.current.availableGenerators).toHaveLength(2)
    )
    await act(() => result.current.setGeneratorScope('my'))
    expect(result.current.effectiveScope).toBe('my')

    setupMocks({ selectedOrgId: 'org-2' })
    await rerender(undefined)
    await waitFor(() =>
      expect(result.current.visibleGeneratorIds).toEqual(
        new Set(['other-1', 'other-2'])
      )
    )
    expect(result.current.effectiveScope).toBe('org')
  })

  it('leaves out generators assigned in other organizations', async () => {
    seedBaseScenario(mockDb)
    seedGenerator(mockDb)
    seedAssignment(mockDb, IDS.memberUser)
    seedOtherOrg()
    mockDb
      .insert(generatorUserAssignments)
      .values({
        id: 'assign-elsewhere',
        generatorId: 'other-1',
        userId: IDS.memberUser,
        assignedAt: '2026-01-15T12:00:00Z'
      })
      .run()
    setupMocks({ userId: IDS.memberUser, isAdmin: false })
    const { result } = await renderHook(() => useGeneratorScope())
    await waitFor(() =>
      expect(result.current.availableGenerators).toHaveLength(1)
    )
    expect(result.current.visibleGeneratorIds).toEqual(new Set([IDS.generator]))
  })
})

function seedOtherOrg() {
  for (const id of ['other-1', 'other-2'])
    mockDb
      .insert(generators)
      .values({
        id,
        organizationId: 'org-2',
        title: id,
        model: 'X',
        maxConsecutiveRunHours: 6,
        requiredRestHours: 3,
        runWarningThresholdPct: 80,
        createdAt: '2026-01-15T12:00:00Z'
      })
      .run()
}
