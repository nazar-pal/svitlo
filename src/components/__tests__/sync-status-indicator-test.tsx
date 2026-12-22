import { useStatus } from '@powersync/react-native'
import { act, fireEvent, render } from '@testing-library/react-native'
import { useNetworkState } from 'expo-network'
import { useToast } from 'heroui-native'
import React from 'react'

import { useAuthSession } from '@/lib/auth/session'
import { createSyncOutbox, type SyncOutbox } from '@/lib/powersync/sync-outbox'
import { SyncOutboxProvider } from '@/lib/powersync/sync-outbox-context'

import { SyncStatusIndicator } from '../sync-status-indicator'

jest.mock('@powersync/react-native', () => ({ useStatus: jest.fn() }))
jest.mock('expo-network', () => ({ useNetworkState: jest.fn() }))
jest.mock('@/lib/auth/session', () => ({ useAuthSession: jest.fn() }))
jest.mock('@/components/blur-dialog-overlay', () => ({
  BlurDialogOverlay: () => null
}))
jest.mock('heroui-native', () => {
  const { Pressable, Text, View } = jest.requireActual('react-native')
  const Slot = ({ children }: { children: React.ReactNode }) => (
    <View>{children}</View>
  )
  const Label = ({ children }: { children: React.ReactNode }) => (
    <Text>{children}</Text>
  )
  function Dialog({
    isOpen,
    children
  }: {
    isOpen: boolean
    children: React.ReactNode
  }) {
    return isOpen ? <View>{children}</View> : null
  }
  Dialog.Portal = Slot
  Dialog.Content = Slot
  Dialog.Close = function Close() {
    return null
  }
  Dialog.Title = Label
  Dialog.Description = Label
  return {
    Dialog,
    Button: ({
      children,
      onPress
    }: {
      children: React.ReactNode
      onPress: () => void
    }) => (
      <Pressable onPress={onPress}>
        <Text>{children}</Text>
      </Pressable>
    ),
    Spinner: () => null,
    useThemeColor: (names: string | string[]) =>
      Array.isArray(names) ? names.map(() => '#000') : '#000',
    useToast: jest.fn()
  }
})

const useStatusMock = useStatus as jest.Mock
const useNetworkStateMock = useNetworkState as jest.Mock
const showToast = jest.fn()
const toast = { show: showToast }

const rejectedRun = {
  table: 'generator_sessions',
  op: 'insert' as const,
  id: 's1',
  reason: 'GENERATOR_ALREADY_ACTIVE',
  item: 'Honda'
}

beforeEach(() => {
  showToast.mockClear()
  jest.mocked(useToast).mockReturnValue({ toast } as never)
  ;(useAuthSession as jest.Mock).mockReturnValue({
    phase: 'authenticated',
    status: 'valid'
  })
  useNetworkStateMock.mockReturnValue({ isConnected: true })
  useStatusMock.mockReturnValue({ connected: true, connecting: false })
})

const renderIndicator = (outbox: SyncOutbox = createSyncOutbox()) =>
  render(<SyncStatusIndicator />, {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <SyncOutboxProvider outbox={outbox}>{children}</SyncOutboxProvider>
    )
  })

describe('SyncStatusIndicator', () => {
  it('shows offline rather than an error while the network is down', async () => {
    useNetworkStateMock.mockReturnValue({ isConnected: false })
    useStatusMock.mockReturnValue({
      connected: false,
      connecting: true,
      downloadError: new Error('Network request failed')
    })

    const { getByText, queryByText } = await renderIndicator()

    getByText('Offline — changes saved locally')
    expect(queryByText('Sync error')).toBeNull()
  })

  it('lists rejected changes with item and reason until they are cleared', async () => {
    const outbox = createSyncOutbox()
    outbox.recordRejection(rejectedRun)
    outbox.recordRejection({
      table: 'generators',
      op: 'update',
      id: 'g1',
      reason: 'violates check constraint "title_not_empty"'
    })
    const { getByText, getByTestId, queryByText, queryByTestId } =
      await renderIndicator(outbox)

    // The sync state stays visible next to the rejections.
    getByText('All changes synced')
    getByText('2 changes could not be synced')

    await fireEvent.press(getByTestId('sync-rejections'))
    getByText('Run: Honda')
    getByText('Generator already has an active session')
    getByText('Generator')
    getByText('The server did not accept this change.')
    expect(queryByText(/check constraint/)).toBeNull()

    await fireEvent.press(getByText('Clear list'))
    expect(outbox.getRejections()).toEqual([])
    expect(queryByTestId('sync-rejections')).toBeNull()
  })

  it('announces a new rejection, but not the ones restored at launch', async () => {
    const outbox = createSyncOutbox()
    outbox.recordRejection(rejectedRun)
    const { queryByText } = await renderIndicator(outbox)
    expect(showToast).not.toHaveBeenCalled()

    await act(() => outbox.recordRejection({ ...rejectedRun, id: 's2' }))
    expect(showToast).toHaveBeenCalledTimes(1)

    expect(queryByText('Changes not saved')).toBeNull()
    await act(() =>
      showToast.mock.calls[0][0].onActionPress({ hide: jest.fn() })
    )
    expect(queryByText('Changes not saved')).not.toBeNull()
  })

  it('announces a second refusal of the same item again', async () => {
    let now = 0
    const outbox = createSyncOutbox({ now: () => ++now })
    outbox.clear()
    await renderIndicator(outbox)

    await act(() => outbox.recordRejection(rejectedRun))
    expect(showToast).toHaveBeenCalledTimes(1)

    await act(() => outbox.recordRejection(rejectedRun))
    expect(showToast).toHaveBeenCalledTimes(2)
  })
})
