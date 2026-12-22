import { fireEvent, render, waitFor } from '@testing-library/react-native'
import { Alert, Linking } from 'react-native'

import { AiSourcesList } from '../ai-sources-list'

it('shows the real host of each safe link', async () => {
  const { getByText, queryByText } = await render(
    <AiSourcesList
      sources={[
        'https://honda.com/manual.pdf',
        'https://honda.com@evil.example/',
        'http://honda.com/plain'
      ]}
    />
  )

  expect(getByText('honda.com/manual.pdf')).toBeTruthy()
  expect(queryByText(/evil|plain/)).toBeNull()
})

it('renders nothing when no link is safe', async () => {
  const { toJSON } = await render(<AiSourcesList sources={['Honda manual']} />)
  expect(toJSON()).toBeNull()
})

it('tells the user when a link cannot be opened', async () => {
  jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no handler'))
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  const { getByRole } = await render(
    <AiSourcesList sources={['https://honda.com/']} />
  )

  await fireEvent.press(getByRole('link'))

  await waitFor(() => expect(alert).toHaveBeenCalledTimes(1))
})
