import { act, render, screen } from '@testing-library/react-native'

import { setLocaleChoice } from '@/lib/i18n'

import { FormKeyboardToolbar } from '../form-keyboard-toolbar'

jest.mock('react-native-keyboard-controller', () => {
  const { Text, View } = jest.requireActual('react-native')
  return {
    KeyboardToolbar: Object.assign(View, {
      Prev: () => null,
      Next: () => null,
      Done: ({ text }: { text?: string }) => <Text>{text ?? 'Done'}</Text>
    })
  }
})

it('labels the dismiss button in the app language', async () => {
  await render(<FormKeyboardToolbar />)
  expect(screen.getByText('Done')).toBeTruthy()

  await act(async () => setLocaleChoice('uk'))
  expect(screen.getByText('Готово')).toBeTruthy()
})
