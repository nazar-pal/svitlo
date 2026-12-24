import { useQuery, useStatus } from '@powersync/react-native'
import { act, fireEvent, render } from '@testing-library/react-native'
import { useNetworkState } from 'expo-network'
import { useToast } from 'heroui-native'
import React from 'react'

import { useAuthSession } from '@/lib/auth/session'
import { createSyncOutbox, type SyncOutbox } from '@/lib/powersync/sync-outbox'
import { SyncOutboxProvider } from '@/lib/powersync/sync-outbox-context'

import { SyncStatusIndicator } from '../sync-status-indicator'

jest.mock('@powersync/react-native', () => ({
  useQuery: jest.fn(),
  useStatus: jest.fn()
}))
jest.mock('expo-network', () => ({ useNetworkState: jest.fn() }))
jest.mock('@/lib/auth/session', () => ({ useAuthSession: jest.fn() }))
jest.mock('@/components/blur-dialog-overlay', () => ({
  BlurDialogOverlay: () => null
}))
jest.mock('heroui-native', () => ({
  ...jest.requireActual('./mock-dialog').mockDialogModule,
  Spinner: () => null,
  useThemeColor: (names: string | string[]) =>
    Array.isArray(names) ? names.map(() => '#000') : '#000',
  useToast: jest.fn()
}))

const useStatusMock = useStatus as jest.Mock
const useQueryMock = useQuery as jest.Mock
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
  useQueryMock.mockReturnValue({ data: [{ count: 0 }] })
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

  it('reports an upload error only while changes wait to upload', async () => {
    useStatusMock.mockReturnValue({
      connected: true,
      connecting: false,
      uploadError: new Error('Network request failed')
    })
    useQueryMock.mockReturnValue({ data: [{ count: 1 }] })
    const { getByText, rerender } = await renderIndicator()
    getByText('Sync error')

    useQueryMock.mockReturnValue({ data: [{ count: 0 }] })
    await rerender(<SyncStatusIndicator />)
    getByText('All changes synced')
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
    getByText('Generator is already running')
    getByText('Generator')
    getByText('The server did not accept this change.')
    expect(queryByText(/check constraint/)).toBeNull()

    await fireEvent.press(getByText('Clear list'))
    expect(outbox.getRejections()).toEqual([])
    expect(queryByTestId('sync-rejections')).toBeNull()
  })

  it('shows when a rejected run took place', async () => {
    const outbox = createSyncOutbox()
    const occurredAt = new Date(2026, 6, 4, 18, 5).getTime()
    outbox.recordRejection({
      ...rejectedRun,
      occurredAt,
      endedAt: new Date(2026, 6, 4, 19, 40).getTime()
    })
    outbox.recordRejection({
      ...rejectedRun,
      id: 's2',
      occurredAt,
      endedAt: new Date(2026, 6, 5, 0, 30).getTime()
    })
    outbox.recordRejection({ ...rejectedRun, id: 's3', occurredAt })
    const { getByText, getByTestId } = await renderIndicator(outbox)

    await fireEvent.press(getByTestId('sync-rejections'))
    getByText('Jul 4, 18:05 – 19:40')
    getByText('Jul 4, 18:05 – Jul 5, 00:30')
    getByText('Jul 4, 18:05')
  })

  it('announces a new rejection, but not the ones restored at launch', async () => {
    let now = 0
    const outbox = createSyncOutbox({ now: () => ++now })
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
