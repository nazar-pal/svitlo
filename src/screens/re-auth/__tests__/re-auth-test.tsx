import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { Alert } from 'react-native'

const mockBack = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockBack }) }))
jest.mock('@/lib/auth/session', () => ({
  useAuthSession: () => ({ identity: { version: 1, userId: 'owner' } })
}))
jest.mock('@/lib/auth/sign-out', () => ({
  signOutFromServer: jest.fn(async () => {})
}))
jest.mock('@/lib/auth/use-apple-sign-in', () => ({ useAppleSignIn: jest.fn() }))
jest.mock('@/components/apple-sign-in-button', () => ({
  AppleSignInButton: () => null
}))
jest.mock('@/lib/auth/auth-client', () => ({
  authClient: { updateUser: jest.fn(), signIn: { email: jest.fn() } }
}))
jest.mock('@/lib/haptics', () => ({
  notifySuccess: jest.fn(),
  notifyWarning: jest.fn()
}))
jest.mock('@/components/uniwind', () => ({
  KeyboardAwareScrollView: jest.requireActual('react-native').View
}))
jest.mock('@/components/form-error', () => {
  const { Text } = jest.requireActual('react-native')
  return {
    FormError: ({ message }: { message?: string }) =>
      message ? <Text>{message}</Text> : null
  }
})
jest.mock(
  '@/components/form/form-field',
  () =>
    jest.requireActual('@/components/form/__tests__/mock-form')
      .mockFormFieldModule
)
jest.mock(
  'heroui-native',
  () =>
    jest.requireActual('@/components/__tests__/mock-dialog').mockDialogModule
)

import { authClient } from '@/lib/auth/auth-client'
import { signOutFromServer } from '@/lib/auth/sign-out'
import { useAppleSignIn } from '@/lib/auth/use-apple-sign-in'

import ReAuthScreen from '../screen'

const signInMock = authClient.signIn.email as unknown as jest.Mock
const alert = jest.spyOn(Alert, 'alert')

let finishAppleSignIn: (userId: string) => void | Promise<void>

beforeEach(() => {
  jest.clearAllMocks()
  alert.mockImplementation(() => {})
  jest.spyOn(console, 'warn').mockImplementation(() => {})
  jest.mocked(useAppleSignIn).mockImplementation(options => {
    finishAppleSignIn = userId => options?.onSuccess?.(userId)
    return { isSigningIn: false, error: '', signIn: jest.fn() }
  })
})

describe('ReAuthScreen', () => {
  it('closes after the same account signs in', async () => {
    await render(<ReAuthScreen />)
    await act(async () => finishAppleSignIn('owner'))

    expect(mockBack).toHaveBeenCalledTimes(1)
    expect(signOutFromServer).not.toHaveBeenCalled()
  })

  it('refuses another account, signs it out and stays open', async () => {
    await render(<ReAuthScreen />)
    await act(async () => finishAppleSignIn('someone-else'))

    expect(alert).toHaveBeenCalledTimes(1)
    expect(signOutFromServer).toHaveBeenCalledTimes(1)
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('reports an unreachable server in the development email form', async () => {
    signInMock.mockRejectedValue(new TypeError('Network request failed'))
    await render(<ReAuthScreen />)

    await fireEvent.press(screen.getByText(/email/))
    await fireEvent.changeText(screen.getByTestId('Email'), 'a@test.com')
    await fireEvent.changeText(screen.getByTestId('Password'), 'password1')
    await fireEvent.press(screen.getByText('Sign in'))

    expect(
      await screen.findByText(/Couldn't reach the server/)
    ).toBeOnTheScreen()
  })

  it('has no email form in a release build', async () => {
    Object.assign(globalThis, { __DEV__: false })
    try {
      await render(<ReAuthScreen />)
      expect(screen.queryByText(/email/)).toBeNull()
    } finally {
      Object.assign(globalThis, { __DEV__: true })
    }
  })
})
