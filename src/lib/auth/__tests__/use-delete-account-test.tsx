import { act, renderHook } from '@testing-library/react-native'
import { Alert } from 'react-native'

jest.mock('expo-apple-authentication', () => ({ signInAsync: jest.fn() }))
jest.mock('../auth-client', () => ({
  authClient: { listAccounts: jest.fn(), getSession: jest.fn() }
}))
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
const getSessionMock = authClient.getSession as unknown as jest.Mock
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
  getSessionMock.mockResolvedValue({ data: { user: {} }, error: null })
})

async function deleteAccount() {
  const { result } = await renderHook(() => useDeleteAccount())
  await act(async () => result.current.deleteAccount())
}

describe('useDeleteAccount', () => {
  it('finishes the deletion when only the answer was lost', async () => {
    deleteAccountMock.mockRejectedValue(new Error('network connection lost'))
    getSessionMock.mockResolvedValue({ data: null, error: null })

    await deleteAccount()

    expect(discardLocalAccount).toHaveBeenCalledTimes(1)
    expect(alert).not.toHaveBeenCalled()
  })

  it('keeps local data when it cannot tell whether the account is gone', async () => {
    deleteAccountMock.mockRejectedValue(new Error('network connection lost'))
    getSessionMock.mockRejectedValue(new Error('offline'))

    await deleteAccount()

    expect(discardLocalAccount).not.toHaveBeenCalled()
    expect(alert).toHaveBeenCalledTimes(1)
  })

  it('is busy only after the deletion is confirmed', async () => {
    confirmMock.mockImplementation(() => {})
    const { result } = await renderHook(() => useDeleteAccount())
    await act(async () => result.current.deleteAccount())
    expect(confirmMock).toHaveBeenCalledTimes(1)
    expect(result.current.isDeleting).toBe(false)

    deleteAccountMock.mockReturnValue(new Promise(() => {}))
    await act(async () => confirmMock.mock.calls[0][2]?.onConfirm?.())
    expect(result.current.isDeleting).toBe(true)
  })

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

  it('keeps local data when the server answers the session check with an error', async () => {
    deleteAccountMock.mockRejectedValue(new Error('500'))
    getSessionMock.mockResolvedValue({ data: null, error: { status: 500 } })

    await deleteAccount()

    expect(discardLocalAccount).not.toHaveBeenCalled()
    expect(alert).toHaveBeenCalledTimes(1)
  })

  it('asks the database, not the cached cookie, whether the session is gone', async () => {
    deleteAccountMock.mockRejectedValue(new Error('network connection lost'))

    await deleteAccount()

    expect(getSessionMock).toHaveBeenCalledWith({
      query: { disableCookieCache: true }
    })
  })

  it('says so and deletes nothing when the sign-in methods cannot be read', async () => {
    listAccountsMock.mockResolvedValue({ data: null, error: { status: 500 } })

    await deleteAccount()

    expect(deleteAccountMock).not.toHaveBeenCalled()
    expect(discardLocalAccount).not.toHaveBeenCalled()
    expect(alert).toHaveBeenCalledTimes(1)
  })

  it('can be tried again after a failure', async () => {
    deleteAccountMock.mockRejectedValueOnce(new Error('500'))
    const { result } = await renderHook(() => useDeleteAccount())

    await act(async () => result.current.deleteAccount())
    expect(result.current.isDeleting).toBe(false)

    await act(async () => result.current.deleteAccount())
    expect(discardLocalAccount).toHaveBeenCalledTimes(1)
  })

  it('asks once when the button is tapped twice', async () => {
    confirmMock.mockImplementation(() => {})
    const { result } = await renderHook(() => useDeleteAccount())
    await act(async () => {
      result.current.deleteAccount()
      result.current.deleteAccount()
    })

    expect(confirmMock).toHaveBeenCalledTimes(1)
  })
})
