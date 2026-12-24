import { act, render } from '@testing-library/react-native'
import { AppState } from 'react-native'

jest.mock('expo-updates', () => ({
  isEnabled: true,
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(),
  useUpdates: jest.fn()
}))
const mockShow = jest.fn()
jest.mock('heroui-native', () => {
  const toast = { show: (options: unknown) => mockShow(options) }
  return { useToast: () => ({ toast }) }
})

import * as Updates from 'expo-updates'

import { UpdateChecker } from '../update-checker'

const checkMock = Updates.checkForUpdateAsync as jest.Mock
const fetchMock = Updates.fetchUpdateAsync as jest.Mock
const useUpdatesMock = Updates.useUpdates as jest.Mock

const available = (id: string) => ({
  isAvailable: true,
  isRollBackToEmbedded: false,
  manifest: { id }
})

let foreground: () => Promise<void>

beforeEach(() => {
  jest.clearAllMocks()
  Object.assign(globalThis, { __DEV__: false })
  jest.spyOn(console, 'warn').mockImplementation(() => {})
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    foreground = () => act(async () => listener('active'))
    return { remove: () => {} }
  })
  useUpdatesMock.mockReturnValue({
    isUpdatePending: false,
    currentlyRunning: { updateId: 'running' }
  })
  checkMock.mockResolvedValue(available('new'))
  fetchMock.mockResolvedValue({ isNew: true })
})
afterEach(() => {
  Object.assign(globalThis, { __DEV__: true })
  jest.restoreAllMocks()
})

describe('UpdateChecker', () => {
  it('downloads an update once, however often its state changes', async () => {
    const { rerender } = await render(<UpdateChecker />)
    for (let i = 0; i < 5; i++) {
      useUpdatesMock.mockReturnValue({
        isUpdateAvailable: true,
        isUpdatePending: false,
        isDownloading: i % 2 === 0,
        currentlyRunning: { updateId: 'running' }
      })
      await rerender(<UpdateChecker />)
    }
    await foreground()

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('waits for the next foreground after a failed download', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    await render(<UpdateChecker />)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    await foreground()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('downloads a newer update published later', async () => {
    await render(<UpdateChecker />)
    checkMock.mockResolvedValue(available('newer'))
    await foreground()

    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('downloads a rollback to the embedded update, which has no manifest', async () => {
    checkMock.mockResolvedValue({
      isAvailable: false,
      isRollBackToEmbedded: true,
      manifest: undefined
    })
    await render(<UpdateChecker />)

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('downloads nothing when there is no update', async () => {
    checkMock.mockResolvedValue({
      isAvailable: false,
      isRollBackToEmbedded: false,
      manifest: undefined
    })
    await render(<UpdateChecker />)

    expect(checkMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('offers a restart only for an update that is not already running', async () => {
    useUpdatesMock.mockReturnValue({
      isUpdatePending: true,
      currentlyRunning: { updateId: 'running' },
      downloadedUpdate: { updateId: 'running' }
    })
    const { rerender } = await render(<UpdateChecker />)
    expect(mockShow).not.toHaveBeenCalled()

    useUpdatesMock.mockReturnValue({
      isUpdatePending: true,
      currentlyRunning: { updateId: 'running' },
      downloadedUpdate: { updateId: 'new' }
    })
    await rerender(<UpdateChecker />)
    expect(mockShow).toHaveBeenCalledTimes(1)
  })
})

it('restarts into the update when the toast action is pressed', async () => {
  const reload = jest.mocked(Updates.reloadAsync).mockResolvedValue()
  useUpdatesMock.mockReturnValue({
    isUpdatePending: true,
    currentlyRunning: { updateId: 'running' },
    downloadedUpdate: { updateId: 'new' }
  })
  await render(<UpdateChecker />)
  const hide = jest.fn()
  mockShow.mock.lastCall[0].onActionPress({ hide })

  expect(hide).toHaveBeenCalledTimes(1)
  expect(reload).toHaveBeenCalledTimes(1)
})

it('does not start a second check while one is running', async () => {
  checkMock.mockReturnValue(new Promise(() => {}))
  await render(<UpdateChecker />)
  await foreground()
  expect(checkMock).toHaveBeenCalledTimes(1)
})
