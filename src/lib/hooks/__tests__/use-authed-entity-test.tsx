import type Database from 'better-sqlite3'
import { act, renderHook } from '@testing-library/react-native'
import { eq } from 'drizzle-orm'
import React from 'react'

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
import { generators } from '@/data/client/db-schema/generators'

import { fakePowerSync } from './fake-powersync'

type TestDb = Awaited<ReturnType<typeof createTestDatabase>>['db']

let mockDb: TestDb
let mockSqlite: Database.Database

jest.mock('expo-router', () => ({
  useLocalSearchParams: jest.fn()
}))

jest.mock('@/lib/powersync', () => ({
  useLocalUser: jest.fn()
}))

jest.mock('@/lib/powersync/database', () => ({
  get db() {
    return mockDb
  }
}))

// `@powersync/react-native` loads native modules, but it re-exports this hook.
jest.mock('@powersync/react-native', () => ({
  useQuery: jest.requireActual('@powersync/react').useQuery
}))

const { PowerSyncContext } = jest.requireActual('@powersync/react')

const { useLocalSearchParams } = jest.requireMock<{
  useLocalSearchParams: jest.Mock
}>('expo-router')

const { useLocalUser } = jest.requireMock<{
  useLocalUser: jest.Mock
}>('@/lib/powersync')

import { useAuthedEntity } from '../use-authed-entity'

async function renderGeneratorEntity() {
  const { powersync, notifyWrite } = fakePowerSync('generators')
  const returnedIds: (string | undefined)[] = []
  const view = await renderHook(
    () => {
      const loaded = useAuthedEntity(['id'], params =>
        mockDb.query.generators.findMany({
          where: eq(generators.id, params.id)
        })
      )
      returnedIds.push(loaded?.entity.id)
      return loaded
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
  return { ...view, notifyWrite, returnedIds }
}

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

it('returns null when user is unauthenticated', async () => {
  useLocalSearchParams.mockReturnValue({ id: IDS.generator })
  useLocalUser.mockReturnValue(null)

  const { result } = await renderGeneratorEntity()

  expect(result.current).toBeNull()
})

it('returns null when a required param is missing', async () => {
  useLocalSearchParams.mockReturnValue({})
  useLocalUser.mockReturnValue({ id: IDS.adminUser })

  const { result } = await renderGeneratorEntity()

  expect(result.current).toBeNull()
})

it('returns null when the query yields no row', async () => {
  seedBaseScenario(mockDb)
  useLocalSearchParams.mockReturnValue({ id: 'does-not-exist' })
  useLocalUser.mockReturnValue({ id: IDS.adminUser })

  const { result } = await renderGeneratorEntity()

  expect(result.current).toBeNull()
})

it('returns { userId, entity } when authed, params present, and row loaded', async () => {
  seedBaseScenario(mockDb)
  seedGenerator(mockDb)
  useLocalSearchParams.mockReturnValue({ id: IDS.generator })
  useLocalUser.mockReturnValue({ id: IDS.adminUser })

  const { result } = await renderGeneratorEntity()

  expect(result.current?.userId).toBe(IDS.adminUser)
  expect(result.current?.entity.id).toBe(IDS.generator)
})

it('follows a change of the row', async () => {
  seedGenerator(mockDb)
  useLocalSearchParams.mockReturnValue({ id: IDS.generator })
  useLocalUser.mockReturnValue({ id: IDS.adminUser })
  const { result, notifyWrite } = await renderGeneratorEntity()

  mockDb.update(generators).set({ title: 'Renamed' }).run()
  await notifyWrite()

  expect(result.current?.entity.title).toBe('Renamed')
})

it('keeps the last loaded row when a sync deletes it', async () => {
  seedGenerator(mockDb)
  useLocalSearchParams.mockReturnValue({ id: IDS.generator })
  useLocalUser.mockReturnValue({ id: IDS.adminUser })
  const { result, notifyWrite } = await renderGeneratorEntity()

  mockDb.delete(generators).run()
  await notifyWrite()

  expect(result.current?.entity.id).toBe(IDS.generator)
})

it('drops the last loaded row when the params ask for a row that is not there', async () => {
  seedGenerator(mockDb)
  useLocalSearchParams.mockReturnValue({ id: IDS.generator })
  useLocalUser.mockReturnValue({ id: IDS.adminUser })
  const { result, rerender } = await renderGeneratorEntity()

  useLocalSearchParams.mockReturnValue({ id: 'does-not-exist' })
  await rerender(undefined)
  await act(async () => {})

  expect(result.current).toBeNull()
})

it('never returns the previous row while the row of the new params loads', async () => {
  seedGenerator(mockDb)
  const [generator] = mockDb.select().from(generators).all()
  mockDb
    .insert(generators)
    .values({ ...generator, id: 'another' })
    .run()
  useLocalSearchParams.mockReturnValue({ id: IDS.generator })
  useLocalUser.mockReturnValue({ id: IDS.adminUser })
  const { result, rerender, returnedIds } = await renderGeneratorEntity()
  returnedIds.length = 0

  useLocalSearchParams.mockReturnValue({ id: 'another' })
  await rerender(undefined)
  await act(async () => {})

  expect(result.current?.entity.id).toBe('another')
  expect(returnedIds).not.toContain(IDS.generator)
})
