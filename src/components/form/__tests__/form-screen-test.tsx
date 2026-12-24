import { fireEvent, render, screen } from '@testing-library/react-native'
import type { ReactNode } from 'react'
import { Text } from 'react-native'

import { FormScreen } from '../form-screen'

jest.mock('expo-router', () => ({
  Stack: {
    Screen: ({ options }: { options: { headerRight: () => ReactNode } }) =>
      options.headerRight()
  }
}))
jest.mock('@/components/uniwind', () => ({
  KeyboardAwareScrollView: jest.requireActual('react-native').View
}))
jest.mock('@/components/form/form-keyboard-toolbar', () => ({
  FormKeyboardToolbar: () => null
}))
jest.mock('@/components/form-error', () => {
  const { Text } = jest.requireActual('react-native')
  return {
    FormError: ({ message }: { message: string }) => <Text>{message}</Text>
  }
})
jest.mock('@/components/navigation/header-submit-button', () => {
  const { Pressable } = jest.requireActual('react-native')
  return {
    HeaderSubmitButton: (props: {
      onPress: () => void
      isDisabled: boolean
    }) => (
      <Pressable
        testID="submit"
        onPress={props.onPress}
        disabled={props.isDisabled}
      />
    )
  }
})

it.each(['default', 'scroll', 'long-form'] as const)(
  'shows the error and submits from the header (%s)',
  async variant => {
    const onSubmit = jest.fn()
    const form = (isSubmitting: boolean) => (
      <FormScreen
        variant={variant}
        onSubmit={onSubmit}
        isSubmitting={isSubmitting}
        formError="Generator not found"
      >
        <Text>fields</Text>
      </FormScreen>
    )
    const { rerender } = await render(form(false))
    expect(screen.getByText('fields')).toBeOnTheScreen()
    expect(screen.getByText('Generator not found')).toBeOnTheScreen()
    await fireEvent.press(screen.getByTestId('submit'))
    expect(onSubmit).toHaveBeenCalledTimes(1)

    await rerender(form(true))
    expect(screen.getByTestId('submit')).toBeDisabled()
  }
)
