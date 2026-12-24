import { act, renderHook } from '@testing-library/react-native'

import type { Generator, GeneratorSession } from '@/data/client/db-schema'
import { useHomeData } from '../use-home-data'

const mockGenerators: Generator[] = [
  {
    id: 'gen-1',
    organizationId: 'org-1',
    title: 'Gen 1',
    model: 'Model A',
    description: null,
    maxConsecutiveRunHours: 8,
    requiredRestHours: 4,
    runWarningThresholdPct: 80,
    createdAt: '2026-01-01T00:00:00Z'
  }
]
const mockSessions: GeneratorSession[] = [
  {
    id: 'sess-1',
    generatorId: 'gen-1',
    startedByUserId: 'user-1',
    stoppedByUserId: 'user-1',
    startedAt: '2026-01-15T04:00:00Z',
    stoppedAt: '2026-01-15T12:00:00Z'
  }
]

jest.mock('@/lib/generator/use-generator-list-data', () => ({
  useGeneratorListData: () => ({
    generators: mockGenerators,
    sessionsByGenerator: new Map([['gen-1', mockSessions]]),
    nextMaintenanceByGenerator: new Map(),
    assignmentsByGenerator: new Map(),
    users: []
  })
}))
jest.mock('@/lib/organization/use-selected-org', () => ({
  useSelectedOrg: () => ({ selectedOrgId: 'org-1' })
}))
jest.mock('@/lib/organization/use-user-orgs', () => ({
  useUserOrgs: () => ({
    userOrgs: [{ id: 'org-1' }],
    isAdmin: () => true,
    isOrgsLoading: false
  })
}))
jest.mock('@/lib/powersync', () => ({ useLocalUser: () => ({ id: 'user-1' }) }))

afterEach(() => jest.useRealTimers())

it('turns resting into available when the rest ends, with no data change', async () => {
  jest.useFakeTimers()
  // Rest runs until 16:00; the minute tick alone would land on 16:00:30.
  jest.setSystemTime(new Date('2026-01-15T15:58:30Z'))

  const { result } = await renderHook(() => useHomeData())
  const status = () => result.current.items[0].statusInfo.status
  expect(status()).toBe('resting')

  await act(() => jest.advanceTimersByTime(89_000))
  expect(status()).toBe('resting')

  await act(() => jest.advanceTimersByTime(1000))
  expect(status()).toBe('available')
})

it('does not keep re-rendering once the rest is over', async () => {
  jest.useFakeTimers()
  jest.setSystemTime(new Date('2026-01-15T17:00:00Z'))
  let renders = 0
  await renderHook(() => {
    renders++
    return useHomeData()
  })
  const before = renders
  for (let i = 0; i < 20; i++) await act(() => jest.advanceTimersByTime(1))
  expect(renders).toBe(before)
})
