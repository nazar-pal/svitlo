import { act, renderHook } from '@testing-library/react-native'
import { Alert } from 'react-native'

jest.mock('expo-apple-authentication', () => ({ signInAsync: jest.fn() }))
jest.mock('../auth-client', () => ({ authClient: { listAccounts: jest.fn() } }))
jest.mock('@/data/client/rpc-client', () => ({
  rpcClient: { user: { deleteAccount: jest.fn() } }
}))
jest.mock('../session', () => ({ useAuthSession: jest.fn() }))
jest.mock('../session-runtime', () => ({ useSessionRuntime: jest.fn() }))
jest.mock('@/lib/alerts', () => ({ confirmDestructive: jest.fn() }))

import * as AppleAuthentication from 'expo-apple-authentication'

import { rpcClient } from '@/data/client/rpc-client'
import { confirmDestructive } from '@/lib/alerts'

import { authClient } from '../auth-client'
import { useAuthSession } from '../session'
import { useSessionRuntime } from '../session-runtime'
import { useDeleteAccount } from '../use-delete-account'

const signInAsyncMock = AppleAuthentication.signInAsync as jest.Mock
const listAccountsMock = authClient.listAccounts as unknown as jest.Mock
const deleteAccountMock = rpcClient.user.deleteAccount as unknown as jest.Mock
const confirmMock = jest.mocked(confirmDestructive)
const isOnline = jest.fn<Promise<boolean>, []>()
const discardLocalAccount = jest.fn(async () => {})
const alert = jest.spyOn(Alert, 'alert')

function setStatus(status: 'valid' | 'expired') {
  ;(useAuthSession as jest.Mock).mockReturnValue({
    status,
    discardLocalAccount
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  alert.mockImplementation(() => {})
  jest.spyOn(console, 'error').mockImplementation(() => {})
  jest.spyOn(console, 'warn').mockImplementation(() => {})
  setStatus('valid')
  ;(useSessionRuntime as jest.Mock).mockReturnValue({ isOnline })
  isOnline.mockResolvedValue(true)
  confirmMock.mockImplementation((_title, _message, options) =>
    options?.onConfirm?.()
  )
  listAccountsMock.mockResolvedValue({
    data: [{ providerId: 'apple' }],
    error: null
  })
  signInAsyncMock.mockResolvedValue({ authorizationCode: 'apple-code' })
  deleteAccountMock.mockResolvedValue({ ok: true })
})

async function deleteAccount() {
  const { result } = await renderHook(() => useDeleteAccount())
  await act(async () => result.current.deleteAccount())
}

describe('useDeleteAccount', () => {
  it('sends a fresh Apple code, then clears this device', async () => {
    await deleteAccount()

    expect(deleteAccountMock).toHaveBeenCalledWith({
      apple: {
        authorizationCode: 'apple-code',
        clientId: expect.stringContaining('com.devnazar.svitlo')
      }
    })
    expect(discardLocalAccount).toHaveBeenCalledTimes(1)
    expect(alert).not.toHaveBeenCalled()
  })

  it('does nothing without the confirmation', async () => {
    confirmMock.mockImplementation((_title, _message, options) =>
      options?.onCancel?.()
    )
    await deleteAccount()

    expect(deleteAccountMock).not.toHaveBeenCalled()
    expect(discardLocalAccount).not.toHaveBeenCalled()
  })

  it('stops when the user closes the Apple sheet', async () => {
    signInAsyncMock.mockRejectedValue(
      Object.assign(new Error('canceled'), { code: 'ERR_REQUEST_CANCELED' })
    )
    await deleteAccount()

    expect(deleteAccountMock).not.toHaveBeenCalled()
    expect(alert).not.toHaveBeenCalled()
  })

  it('still deletes the account when Apple is unavailable', async () => {
    signInAsyncMock.mockRejectedValue(new Error('Apple is down'))
    await deleteAccount()

    expect(deleteAccountMock).toHaveBeenCalledWith({ apple: undefined })
    expect(discardLocalAccount).toHaveBeenCalledTimes(1)
  })

  it('does not show the Apple sheet to a user without an Apple account', async () => {
    listAccountsMock.mockResolvedValue({
      data: [{ providerId: 'credential' }],
      error: null
    })
    await deleteAccount()

    expect(signInAsyncMock).not.toHaveBeenCalled()
    expect(deleteAccountMock).toHaveBeenCalledTimes(1)
  })

  it('keeps the session and local data when the server fails', async () => {
    deleteAccountMock.mockRejectedValue(new Error('500'))
    await deleteAccount()

    expect(discardLocalAccount).not.toHaveBeenCalled()
    expect(alert).toHaveBeenCalledTimes(1)
  })

  it('is refused offline and with an expired session', async () => {
    isOnline.mockResolvedValueOnce(false)
    await deleteAccount()
    setStatus('expired')
    await deleteAccount()

    expect(alert).toHaveBeenCalledTimes(2)
    expect(confirmMock).not.toHaveBeenCalled()
    expect(deleteAccountMock).not.toHaveBeenCalled()
  })
})
