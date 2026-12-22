import { act, fireEvent, render } from '@testing-library/react-native'
import React from 'react'

jest.mock('heroui-native', () => {
  const { Pressable, Text } = jest.requireActual('react-native')
  function Button({
    children,
    onPress
  }: {
    children: React.ReactNode
    onPress?: () => void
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

import { InitialSyncScreen } from '../initial-sync-screen'

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

describe('InitialSyncScreen', () => {
  it('offers Sign Out only after 15 seconds', async () => {
    const signOut = jest.fn(async () => {})
    ;(useAuthSession as jest.Mock).mockReturnValue({ signOut })
    const { getByText, queryByText } = await render(
      <InitialSyncScreen progress={null} />
    )
    expect(queryByText('Sign Out')).toBeNull()

    await act(async () => jest.advanceTimersByTime(14_999))
    expect(queryByText('Sign Out')).toBeNull()

    await act(async () => jest.advanceTimersByTime(1))
    await fireEvent.press(getByText('Sign Out'))
    expect(signOut).toHaveBeenCalledTimes(1)
  })
})
