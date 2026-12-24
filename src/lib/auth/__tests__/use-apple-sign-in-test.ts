import { act, renderHook } from '@testing-library/react-native'

jest.mock('expo-apple-authentication', () => ({
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
  signInAsync: jest.fn()
}))
jest.mock('../auth-client', () => ({
  authClient: { signIn: { social: jest.fn() }, updateUser: jest.fn() }
}))

import * as AppleAuthentication from 'expo-apple-authentication'

import { authClient } from '../auth-client'
import { useAppleSignIn } from '../use-apple-sign-in'

const signInAsyncMock = jest.mocked(AppleAuthentication.signInAsync)
const socialMock = authClient.signIn.social as unknown as jest.Mock
const updateUserMock = authClient.updateUser as unknown as jest.Mock

function authorizeAs(givenName: string | null, familyName: string | null) {
  signInAsyncMock.mockResolvedValue({
    identityToken: 'token',
    fullName: { givenName, familyName }
    // Only the fields the app reads.
  } as unknown as AppleAuthentication.AppleAuthenticationCredential)
}

const appleError = (code: string) =>
  Object.assign(new Error('raw native text'), { code })

async function signIn() {
  const onSuccess = jest.fn()
  const { result } = await renderHook(() => useAppleSignIn({ onSuccess }))
  await act(async () => result.current.signIn())
  return { result, onSuccess }
}

beforeEach(() => {
  jest.resetAllMocks()
  jest.spyOn(console, 'warn').mockImplementation(() => {})
  jest.spyOn(console, 'error').mockImplementation(() => {})
  authorizeAs('Olena', 'Koval')
  socialMock.mockResolvedValue({
    data: { user: { id: 'user-1', name: 'Olena Koval' } },
    error: null
  })
  updateUserMock.mockResolvedValue({ data: {}, error: null })
})

describe('useAppleSignIn', () => {
  it('sends the name together with the sign-in request', async () => {
    const { onSuccess } = await signIn()

    expect(socialMock).toHaveBeenCalledWith({
      provider: 'apple',
      idToken: {
        token: 'token',
        user: { name: { firstName: 'Olena', lastName: 'Koval' } }
      }
    })
    expect(updateUserMock).not.toHaveBeenCalled()
    expect(onSuccess).toHaveBeenCalledWith('user-1')
  })

  it('fills in the name of an existing user who has none', async () => {
    socialMock.mockResolvedValue({
      data: { user: { id: 'user-1', name: '' } },
      error: null
    })
    await signIn()

    expect(updateUserMock).toHaveBeenCalledWith({ name: 'Olena Koval' })
  })

  it('says nothing when the user closes the Apple sheet', async () => {
    signInAsyncMock.mockRejectedValue(appleError('ERR_REQUEST_CANCELED'))
    const { result, onSuccess } = await signIn()

    expect(result.current.error).toBe('')
    expect(result.current.isSigningIn).toBe(false)
    expect(onSuccess).not.toHaveBeenCalled()
  })

  it('shows its own text for other Apple failures', async () => {
    signInAsyncMock.mockRejectedValue(appleError('ERR_REQUEST_UNKNOWN'))
    const { result } = await signIn()

    expect(result.current.error).toContain("Couldn't sign in with Apple")
  })

  it('shows a message when the server cannot be reached', async () => {
    socialMock.mockRejectedValue(new TypeError('Network request failed'))
    const { result } = await signIn()

    expect(result.current.error).toContain("Couldn't reach the server")
    expect(result.current.isSigningIn).toBe(false)
  })

  it('asks Apple for the name and the email', async () => {
    await signIn()

    expect(signInAsyncMock).toHaveBeenCalledWith({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL
      ]
    })
  })

  it('still signs in when the missing name cannot be saved', async () => {
    socialMock.mockResolvedValue({
      data: { user: { id: 'user-1', name: '' } },
      error: null
    })
    updateUserMock.mockRejectedValue(new TypeError('Network request failed'))
    const { result, onSuccess } = await signIn()

    expect(onSuccess).toHaveBeenCalledWith('user-1')
    expect(result.current.error).toBe('')
  })

  it('does not send an empty name when Apple supplies none', async () => {
    authorizeAs(null, null)
    socialMock.mockResolvedValue({
      data: { user: { id: 'user-1', name: '' } },
      error: null
    })
    await signIn()

    expect(updateUserMock).not.toHaveBeenCalled()
  })
})
