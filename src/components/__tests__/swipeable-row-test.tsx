import { act, fireEvent, render } from '@testing-library/react-native'
import React from 'react'
import { Text } from 'react-native'

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native')
  const { useState } = jest.requireActual('react')
  return {
    __esModule: true,
    default: {
      View,
      createAnimatedComponent: (component: unknown) => component
    },
    interpolate: () => 0,
    useAnimatedStyle: () => ({}),
    useSharedValue: (initial: unknown) =>
      useState(() => {
        let value = initial
        return {
          get: () => value,
          set: (next: unknown) => {
            value = next
          }
        }
      })[0],
    withSpring: (value: unknown) => value
  }
})

jest.mock('react-native-worklets', () => ({ scheduleOnRN: jest.fn() }))

jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  usePanGesture: jest.fn(),
  useSimultaneousGestures: jest.fn(),
  useTapGesture: jest.fn()
}))

jest.mock('heroui-native', () => ({ useThemeColor: () => 'white' }))

jest.mock('@/lib/haptics', () => ({
  impactLight: jest.fn(),
  impactMedium: jest.fn(),
  notifySuccess: jest.fn()
}))

import { setLocaleChoice } from '@/lib/i18n'

import { SwipeableRow } from '../swipeable-row'

afterEach(async () => {
  await act(async () => setLocaleChoice('en'))
})

describe('SwipeableRow', () => {
  it('names the delete button and action in the app language', async () => {
    setLocaleChoice('uk')
    const { getByLabelText, getByRole } = await render(
      <SwipeableRow onDelete={() => {}} accessibilityLabel="Honda">
        <Text>Honda</Text>
      </SwipeableRow>
    )

    expect(
      getByLabelText('Видалити', { includeHiddenElements: true })
    ).toBeTruthy()
    expect(
      getByRole('button', { name: 'Honda' }).props.accessibilityActions
    ).toEqual([{ name: 'delete', label: 'Видалити' }])
  })

  it('lets VoiceOver open and delete the row without a swipe', async () => {
    const onDelete = jest.fn()
    const onPress = jest.fn()
    const { getByRole } = await render(
      <SwipeableRow
        onDelete={onDelete}
        onPress={onPress}
        accessibilityLabel="Honda"
      >
        <Text>Honda</Text>
      </SwipeableRow>
    )
    const row = getByRole('button', { name: 'Honda' })

    await fireEvent(row, 'accessibilityTap')
    expect(onPress).toHaveBeenCalledTimes(1)

    await fireEvent(row, 'accessibilityAction', {
      nativeEvent: { actionName: 'delete' }
    })
    expect(onDelete).toHaveBeenCalledTimes(1)
  })

  it('offers no delete on a row without onDelete', async () => {
    const { queryByLabelText, getByText } = await render(
      <SwipeableRow accessibilityLabel="Honda">
        <Text>Honda</Text>
      </SwipeableRow>
    )
    expect(getByText('Honda')).toBeTruthy()
    expect(
      queryByLabelText('Delete', { includeHiddenElements: true })
    ).toBeNull()
  })
})
