import { fireEvent, render } from '@testing-library/react-native'
import React from 'react'

jest.mock('heroui-native', () => {
  const { Pressable, Text } = jest.requireActual('react-native')
  function Button({
    children,
    onPress
  }: {
    children: React.ReactNode
    onPress?: () => void
    variant?: string
  }) {
    return (
      <Pressable accessibilityRole="button" onPress={onPress}>
        <Text>{children}</Text>
      </Pressable>
    )
  }
  return { Button }
})

jest.mock('@/lib/auth/session', () => ({
  useAuthSession: jest.fn()
}))

import { useAuthSession } from '@/lib/auth/session'
import { setLocaleChoice } from '@/lib/i18n'

import { StartupErrorScreen } from '../error-screen'

const useAuthSessionMock = useAuthSession as jest.Mock

let signOut: jest.Mock

beforeEach(() => {
  jest.clearAllMocks()
  signOut = jest.fn(async () => {})
  useAuthSessionMock.mockReturnValue({
    signOut
  })
})

describe('StartupErrorScreen', () => {
  afterEach(() => setLocaleChoice('auto'))

  it('is translated', async () => {
    setLocaleChoice('uk')
    const { getByText } = await render(
      <StartupErrorScreen onRetry={() => {}} />
    )

    expect(getByText('Щось пішло не так')).toBeTruthy()
    expect(getByText('Спробувати ще раз')).toBeTruthy()
  })

  it('Try Again calls onRetry', async () => {
    const onRetry = jest.fn()
    const { getByText } = await render(<StartupErrorScreen onRetry={onRetry} />)
    await fireEvent.press(getByText('Try Again'))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('Sign Out goes through the sign-out that warns about unsynced changes', async () => {
    const { getByText } = await render(
      <StartupErrorScreen onRetry={() => {}} />
    )
    await fireEvent.press(getByText('Sign Out'))

    expect(signOut).toHaveBeenCalledTimes(1)
  })
})
