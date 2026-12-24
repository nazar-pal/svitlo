import { fireEvent, render, screen } from '@testing-library/react-native'

jest.mock('expo-splash-screen', () => ({ hideAsync: jest.fn(async () => {}) }))

import * as SplashScreen from 'expo-splash-screen'

import { setLocaleChoice } from '@/lib/i18n'

import { RootErrorScreen } from '../root-error-screen'

beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}))
afterEach(() => setLocaleChoice('auto'))

it('shows a translated way out instead of a stuck splash screen', async () => {
  setLocaleChoice('uk')
  const retry = jest.fn(async () => {})
  await render(<RootErrorScreen error={new Error('raw')} retry={retry} />)

  expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1)
  expect(screen.queryByText('raw')).toBeNull()

  await fireEvent.press(screen.getByText('Спробувати ще раз'))
  expect(retry).toHaveBeenCalledTimes(1)
})
