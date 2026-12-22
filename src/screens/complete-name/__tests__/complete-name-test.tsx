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
jest.mock('@/components/form/form-field', () => {
  const { TextInput } = jest.requireActual('react-native')
  return {
    FormField: ({
      binding,
      label
    }: {
      binding: { value: string; onChangeText: (text: string) => void }
      label: string
    }) => (
      <TextInput
        accessibilityLabel={label}
        value={binding.value}
        onChangeText={binding.onChangeText}
      />
    )
  }
})
jest.mock('heroui-native', () => {
  const { Pressable, Text } = jest.requireActual('react-native')
  return {
    Button: ({
      children,
      onPress
    }: {
      children: React.ReactNode
      onPress?: () => void
    }) => (
      <Pressable onPress={onPress}>
        <Text>{children}</Text>
      </Pressable>
    )
  }
})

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

    await fireEvent.changeText(screen.getByLabelText('Name'), 'Olena')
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
})
