import { screen } from '@testing-library/react-native'
import { renderRouter } from 'expo-router/testing-library'
import { Text } from 'react-native'

import AuthLayout from '@/app/(auth)/_layout'

afterEach(() => Object.assign(globalThis, { __DEV__: true }))

it.each([
  { dev: true, shown: 'email form' },
  { dev: false, shown: 'sign in' }
])(
  'opens $shown for /email-auth when __DEV__ is $dev',
  async ({ dev, shown }) => {
    Object.assign(globalThis, { __DEV__: dev })
    await renderRouter(
      {
        '(auth)/_layout': AuthLayout,
        '(auth)/sign-in': () => <Text>sign in</Text>,
        '(auth)/email-auth': () => <Text>email form</Text>
      },
      { initialUrl: '/email-auth' }
    )
    expect(screen.getByText(shown)).toBeOnTheScreen()
  }
)
