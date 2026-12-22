import type { DifferentialHookOptions } from '@powersync/react/lib/hooks/watched/watch-types'
import { act, renderHook } from '@testing-library/react-native'
import { eq } from 'drizzle-orm'
import React from 'react'

import { generators, type Generator } from '@/data/client/db-schema/generators'
import { IDS, seedGenerator } from '@/data/client/mutations/__tests__/seed'
import {
  closeDatabase,
  createTestDatabase,
  resetDatabase
} from '@/data/client/mutations/__tests__/test-db'
import { differential } from '@/lib/powersync/differential'

// `@powersync/react-native` loads native modules, but it re-exports this hook.
jest.mock('@powersync/react-native', () => ({
  useQuery: jest.requireActual('@powersync/react').useQuery
}))
jest.mock('@/lib/powersync/database', () => ({ db: null }))

const { PowerSyncContext } = jest.requireActual('@powersync/react')
// Not exported by the package, hence the file path.
const { CustomQuery } = jest.requireActual(
  '../../../../node_modules/@powersync/shared-internals/lib/client/CustomQuery.js'
)
const {
  useDrizzleQuery
}: typeof import('../use-drizzle-query') = require('../use-drizzle-query')

type TestDb = Awaited<ReturnType<typeof createTestDatabase>>
let testDb: TestDb

/** Runs the SDK's real watched queries; `notifyWrite` stands in for a write. */
function fakePowerSync() {
  const onChangeHandlers = new Set<() => Promise<void>>()
  const powersync = {
    registerListener: () => () => {},
    waitForReady: async () => {},
    resolveTables: async () => ['generators'],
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
    watchedQueries: () => onChangeHandlers.size,
    notifyWrite: () =>
      act(async () => {
        for (const onChange of onChangeHandlers) await onChange()
      })
  }
}

async function renderGeneratorQuery(
  initialId: string | null,
  options?: DifferentialHookOptions<Generator>
) {
  const { powersync, ...controls } = fakePowerSync()
  let renders = 0
  const view = await renderHook(
    ({ id }: { id: string | null }) => {
      renders++
      return useDrizzleQuery(
        id
          ? testDb.db.select().from(generators).where(eq(generators.id, id))
          : undefined,
        options
      )
    },
    {
      initialProps: { id: initialId },
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <PowerSyncContext.Provider value={powersync}>
          {children}
        </PowerSyncContext.Provider>
      )
    }
  )
  await act(async () => {})
  return { ...view, ...controls, renders: () => renders }
}

beforeAll(async () => {
  testDb = await createTestDatabase()
})
beforeEach(() => {
  resetDatabase(testDb.sqlite)
  seedGenerator(testDb.db)
})
afterAll(() => closeDatabase(testDb.sqlite))

describe('useDrizzleQuery', () => {
  it('runs nothing while the query is deferred', async () => {
    const { result, watchedQueries } = await renderGeneratorQuery(null)

    expect(result.current).toMatchObject({ data: [], isLoading: false })
    expect(watchedQueries()).toBe(0)
  })

  it('drops the loaded rows when the query becomes deferred, as on sign-out', async () => {
    const { result, rerender, watchedQueries } = await renderGeneratorQuery(
      IDS.generator
    )
    expect(result.current.data).toHaveLength(1)

    await rerender({ id: null })
    expect(result.current.data).toEqual([])
    expect(watchedQueries()).toBe(0)

    await rerender({ id: IDS.generator })
    await act(async () => {})
    expect(result.current.data).toHaveLength(1)
  })

  it('loads the rows of the new parameters', async () => {
    const { result, rerender } = await renderGeneratorQuery(IDS.generator)

    await rerender({ id: 'another' })
    await act(async () => {})
    expect(result.current.data).toEqual([])
  })

  it('does not render for a write that leaves a differential result unchanged', async () => {
    const { result, notifyWrite, renders } = await renderGeneratorQuery(
      IDS.generator,
      differential()
    )
    expect(result.current.data).toHaveLength(1)
    const before = renders()

    await notifyWrite()

    expect(renders()).toBe(before)
  })

  it('renders once for a write that changes the result', async () => {
    const { result, notifyWrite, renders } = await renderGeneratorQuery(
      IDS.generator,
      differential()
    )
    const before = renders()

    testDb.db.update(generators).set({ title: 'Renamed' }).run()
    await notifyWrite()

    expect(result.current.data).toMatchObject([{ title: 'Renamed' }])
    expect(renders()).toBe(before + 1)
  })
})
