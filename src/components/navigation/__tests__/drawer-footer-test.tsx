import { fireEvent, render, screen } from '@testing-library/react-native'

const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('@/lib/auth/session', () => ({ useAuthSession: jest.fn() }))
jest.mock('@/lib/auth/use-delete-account', () => ({
  useDeleteAccount: jest.fn()
}))
jest.mock('heroui-native', () => {
  const { Pressable, Text } = jest.requireActual('react-native')
  function Button({
    children,
    testID,
    isDisabled,
    onPress
  }: {
    children: React.ReactNode
    testID?: string
    isDisabled?: boolean
    onPress?: () => void
  }) {
    return (
      <Pressable testID={testID} disabled={isDisabled} onPress={onPress}>
        <Text>{children}</Text>
      </Pressable>
    )
  }
  Button.Label = Text
  return { Button }
})

import { useAuthSession } from '@/lib/auth/session'
import { useDeleteAccount } from '@/lib/auth/use-delete-account'

import { DrawerFooter } from '../drawer-footer'

const signOut = jest.fn()
const deleteAccount = jest.fn()

beforeEach(() => {
  jest.clearAllMocks()
  signOut.mockResolvedValue(undefined)
  ;(useAuthSession as jest.Mock).mockReturnValue({ status: 'valid', signOut })
  ;(useDeleteAccount as jest.Mock).mockReturnValue({
    deleteAccount,
    isDeleting: false
  })
})

describe('DrawerFooter', () => {
  it('offers the privacy policy and account deletion to signed-in users', async () => {
    await render(<DrawerFooter />)

    await fireEvent.press(screen.getByText('Privacy Policy'))
    expect(mockPush).toHaveBeenCalledWith('/privacy-policy')

    await fireEvent.press(screen.getByText('Delete Account'))
    expect(deleteAccount).toHaveBeenCalledTimes(1)
  })

  it('ignores a second tap on Sign Out while the first is running', async () => {
    signOut.mockReturnValue(new Promise(() => {}))
    await render(<DrawerFooter />)

    await fireEvent.press(screen.getByTestId('drawer-sign-out'))
    await fireEvent.press(screen.getByTestId('drawer-sign-out'))

    expect(signOut).toHaveBeenCalledTimes(1)
  })

  it('blocks signing out while the account is being deleted', async () => {
    ;(useDeleteAccount as jest.Mock).mockReturnValue({
      deleteAccount,
      isDeleting: true
    })
    await render(<DrawerFooter />)

    await fireEvent.press(screen.getByTestId('drawer-sign-out'))
    expect(signOut).not.toHaveBeenCalled()
  })
})

it('offers to sign in again only after the session expired', async () => {
  const { rerender } = await render(<DrawerFooter />)
  expect(screen.queryByText('Sign In')).toBeNull()

  jest.mocked<() => object>(useAuthSession).mockReturnValue({
    status: 'expired',
    signOut
  })
  await rerender(<DrawerFooter />)
  await fireEvent.press(screen.getByText('Sign In'))
  expect(mockPush).toHaveBeenCalledWith('/(protected)/re-auth')
})

it('does not start deleting the account while signing out', async () => {
  signOut.mockReturnValue(new Promise(() => {}))
  await render(<DrawerFooter />)
  await fireEvent.press(screen.getByTestId('drawer-sign-out'))
  await fireEvent.press(screen.getByTestId('drawer-delete-account'))
  expect(deleteAccount).not.toHaveBeenCalled()
})
