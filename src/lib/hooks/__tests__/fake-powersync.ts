import { act } from '@testing-library/react-native'

// Not exported by the package, hence the file path.
const { CustomQuery } = jest.requireActual(
  '../../../../node_modules/@powersync/shared-internals/lib/client/CustomQuery.js'
)

/** Runs the SDK's real watched queries; `notifyWrite` stands in for a write. */
export function fakePowerSync(table: string) {
  const onChangeHandlers = new Set<() => Promise<void>>()
  const powersync = {
    registerListener: () => () => {},
    waitForReady: async () => {},
    resolveTables: async () => [table],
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
