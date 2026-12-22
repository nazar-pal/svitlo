import { act, render } from '@testing-library/react-native'

const mockShow = jest.fn()
jest.mock('heroui-native', () => ({
  Button: () => null,
  Dialog: () => null,
  useThemeColor: () => 'black',
  useToast: () => ({ toast: { show: mockShow } })
}))
jest.mock('@/components/blur-dialog-overlay', () => ({
  BlurDialogOverlay: () => null
}))
jest.mock('expo-symbols', () => ({ SymbolView: () => null }))
jest.mock('@/lib/powersync/sync-outbox-context', () => {
  const { useSyncExternalStore } = jest.requireActual('react')
  return {
    useSyncOutbox: () => mockOutbox.current,
    useSyncRejections: () =>
      useSyncExternalStore(
        (listener: () => void) => mockOutbox.current.subscribe(listener),
        () => mockOutbox.current.getRejections()
      )
  }
})

import { createSyncOutbox, type SyncOutbox } from '@/lib/powersync/sync-outbox'

import { SyncRejections } from '../sync-rejections'

const mockOutbox = {} as { current: SyncOutbox }
const rejection = {
  table: 'generators',
  op: 'update',
  id: 'g1',
  reason: 'NOT_ADMIN'
} as const

beforeEach(() => {
  mockShow.mockClear()
  let now = 0
  mockOutbox.current = createSyncOutbox({ now: () => ++now })
  mockOutbox.current.clear()
})

describe('SyncRejections', () => {
  it('announces every refused change, also a second one for the same item', async () => {
    await render(<SyncRejections />)
    expect(mockShow).not.toHaveBeenCalled()

    await act(async () => mockOutbox.current.recordRejection(rejection))
    expect(mockShow).toHaveBeenCalledTimes(1)

    await act(async () => mockOutbox.current.recordRejection(rejection))
    expect(mockShow).toHaveBeenCalledTimes(2)
  })

  it('does not announce what was already there when the app opened', async () => {
    mockOutbox.current.recordRejection(rejection)

    await render(<SyncRejections />)

    expect(mockShow).not.toHaveBeenCalled()
  })
})
