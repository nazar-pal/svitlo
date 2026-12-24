import { fireEvent, render, screen } from '@testing-library/react-native'

const mockSignOut = jest.fn(async () => {})
jest.mock('@/lib/auth/session', () => ({
  useAuthSession: () => ({ signOut: mockSignOut })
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

import CompleteNameScreen from '../screen'

const updateUserMock = authClient.updateUser as unknown as jest.Mock

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('CompleteNameScreen', () => {
  it('says so when the name cannot be saved offline', async () => {
    updateUserMock.mockRejectedValue(new TypeError('Network request failed'))
    await render(<CompleteNameScreen />)

    await fireEvent.changeText(screen.getByTestId('Name'), 'Olena')
    await fireEvent.press(screen.getByText('Continue'))

    expect(
      await screen.findByText(/Couldn't reach the server/)
    ).toBeOnTheScreen()
  })

  it('can be left by signing out', async () => {
    await render(<CompleteNameScreen />)
    await fireEvent.press(screen.getByText('Sign Out'))

    expect(mockSignOut).toHaveBeenCalledTimes(1)
  })

  it('does not save a name while signing out', async () => {
    mockSignOut.mockReturnValueOnce(new Promise(() => {}))
    await render(<CompleteNameScreen />)
    await fireEvent.changeText(screen.getByTestId('Name'), 'Olena')
    await fireEvent.press(screen.getByText('Sign Out'))
    await fireEvent.press(screen.getByText('Continue'))

    expect(updateUserMock).not.toHaveBeenCalled()
  })
})

it('saves the typed name', async () => {
  updateUserMock.mockResolvedValue({ data: {}, error: null })
  await render(<CompleteNameScreen />)
  await fireEvent.changeText(screen.getByTestId('Name'), 'Olena')
  await fireEvent.press(screen.getByText('Continue'))

  expect(updateUserMock).toHaveBeenCalledWith({ name: 'Olena' })
})
