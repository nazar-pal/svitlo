import { act, fireEvent, render, screen } from '@testing-library/react-native'
import type { ComponentType, ReactNode } from 'react'

import { setLocaleChoice } from '@/lib/i18n'

import { FormKeyboardToolbar } from '../form-keyboard-toolbar'

interface MockToolbarItemProps {
  button: ComponentType<Record<string, unknown>>
  text?: ReactNode
}

const mockPress = jest.fn()

// Like the library, gives every button a fixed English label and hint.
jest.mock('react-native-keyboard-controller', () => {
  const { Text, View } = jest.requireActual('react-native')
  const item = (label: string, hint: string, id: string, disabled?: boolean) =>
    function MockToolbarItem({ button: Button, text }: MockToolbarItemProps) {
      return (
        <Button
          accessibilityLabel={label}
          accessibilityHint={hint}
          testID={`keyboard.toolbar.${id}`}
          disabled={disabled}
          onPress={() => mockPress(id)}
        >
          <Text>{text}</Text>
        </Button>
      )
    }
  return {
    KeyboardToolbar: Object.assign(View, {
      Prev: item(
        'Previous',
        'Moves focus to the previous field',
        'previous',
        true
      ),
      Next: item('Next', 'Moves focus to the next field', 'next'),
      Done: item('Done', 'Closes the keyboard', 'done')
    })
  }
})

beforeEach(() => mockPress.mockReset())

afterEach(async () => {
  await act(async () => setLocaleChoice('en'))
})

it('shows and announces the buttons in the app language', async () => {
  await render(<FormKeyboardToolbar />)
  expect(screen.getByText('Done')).toBeTruthy()

  await act(async () => setLocaleChoice('uk'))
  expect(screen.getByText('Готово')).toBeTruthy()

  for (const [id, name] of [
    ['previous', 'Попереднє поле'],
    ['next', 'Наступне поле'],
    ['done', 'Готово']
  ]) {
    const button = screen.getByRole('button', { name })
    expect(button).toHaveProp('testID', `keyboard.toolbar.${id}`)
    expect(button.props.accessibilityHint).toBeUndefined()
  }
})

it('keeps what the library does with each button', async () => {
  await render(<FormKeyboardToolbar />)

  await fireEvent.press(screen.getByRole('button', { name: 'Done' }))
  expect(mockPress).toHaveBeenCalledWith('done')
  expect(screen.getByRole('button', { name: 'Previous field' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Next field' })).toBeEnabled()
})
