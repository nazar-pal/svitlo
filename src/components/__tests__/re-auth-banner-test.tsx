import { fireEvent, render, screen } from '@testing-library/react-native'

const mockPush = jest.fn()
jest.mock('@powersync/react-native', () => ({ useQuery: jest.fn() }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0 })
}))
jest.mock('@/lib/auth/session', () => ({ useAuthSession: jest.fn() }))
jest.mock('heroui-native', () => {
  const { Pressable, Text, View } = jest.requireActual('react-native')
  function Button({
    children,
    onPress
  }: {
    children: React.ReactNode
    onPress?: () => void
  }) {
    return (
      <Pressable onPress={onPress}>
        <Text>{children}</Text>
      </Pressable>
    )
  }
  function Alert({ children }: { children: React.ReactNode }) {
    return <View>{children}</View>
  }
  Alert.Indicator = View
  Alert.Content = View
  Alert.Description = Text
  return { Alert, Button }
})

import { useQuery } from '@powersync/react-native'

import { useAuthSession } from '@/lib/auth/session'

import { ReAuthBanner } from '../re-auth-banner'

function setState(status: 'valid' | 'expired', pendingCount: number) {
  ;(useAuthSession as jest.Mock).mockReturnValue({ status })
  ;(useQuery as jest.Mock).mockReturnValue({ data: [{ count: pendingCount }] })
}

describe('ReAuthBanner', () => {
  it('comes back when changes pile up after it was dismissed', async () => {
    setState('expired', 0)
    const { rerender } = await render(<ReAuthBanner />)
    await fireEvent.press(screen.getByText('Dismiss'))
    expect(screen.queryByText('Sign In')).toBeNull()

    setState('expired', 2)
    await rerender(<ReAuthBanner />)

    expect(screen.getByText('Sign In')).toBeOnTheScreen()
    expect(screen.getByText(/2/)).toBeOnTheScreen()
    expect(screen.queryByText('Dismiss')).toBeNull()
  })

  it('comes back when the session expires again', async () => {
    setState('expired', 0)
    const { rerender } = await render(<ReAuthBanner />)
    await fireEvent.press(screen.getByText('Dismiss'))

    setState('valid', 0)
    await rerender(<ReAuthBanner />)
    setState('expired', 0)
    await rerender(<ReAuthBanner />)

    expect(screen.getByText('Sign In')).toBeOnTheScreen()
  })
})

it('opens the sign-in sheet', async () => {
  setState('expired', 0)
  await render(<ReAuthBanner />)
  await fireEvent.press(screen.getByText('Sign In'))
  expect(mockPush).toHaveBeenCalledWith('/(protected)/re-auth')
})
