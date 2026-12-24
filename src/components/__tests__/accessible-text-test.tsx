import { render, screen } from '@testing-library/react-native'

import { Text } from '../accessible-text'

jest.mock('uniwind/components/Text', () => ({
  __esModule: true,
  default: jest.requireActual('react-native').View
}))

it.each([
  [undefined, true],
  [true, true],
  [false, false]
])('turns accessible %p into %p', async (accessible, expected) => {
  await render(<Text testID="text" accessible={accessible} />)

  expect(screen.getByTestId('text').props.accessible).toBe(expected)
})
