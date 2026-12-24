import { act, screen } from '@testing-library/react-native'
import { renderRouter } from 'expo-router/testing-library'
import type { ReactElement, ReactNode } from 'react'
import { Text } from 'react-native'

import CompleteProfileLayout from '@/app/(complete-profile)/_layout'
import AuthLayout from '@/app/(auth)/_layout'
import { setLocaleChoice } from '@/lib/i18n'

// Loaded by file name, because these tests run as iOS and an import would find
// the `.native` layouts.
const { default: RootLayout }: { default: () => ReactElement } =
  jest.requireActual('@/app/_layout.tsx')
const { default: WebLayout }: { default: () => ReactElement } =
  jest.requireActual('@/app/(web)/_layout.tsx')
const { default: ProtectedLayout }: { default: () => ReactElement } =
  jest.requireActual('@/app/(protected)/_layout.tsx')

jest.mock('@/global.css', () => ({}))
jest.mock('heroui-native', () => ({
  HeroUINativeProvider: ({ children }: { children: ReactNode }) => children
}))

const documentElement = { lang: 'en' }

function openWebsite(initialUrl: string) {
  return renderRouter(
    {
      _layout: RootLayout,
      '(web)/_layout': WebLayout,
      '(web)/index': () => <Text>landing page</Text>,
      '(web)/privacy-policy': () => <Text>privacy policy</Text>,
      '(auth)/_layout': AuthLayout,
      '(auth)/sign-in': () => <Text>sign in</Text>,
      '(complete-profile)/_layout': CompleteProfileLayout,
      '(complete-profile)/complete-name': () => <Text>complete name</Text>,
      '(protected)/_layout': ProtectedLayout,
      '(protected)/re-auth': () => <Text>sign in again</Text>
    },
    { initialUrl }
  )
}

beforeEach(() => {
  documentElement.lang = 'en'
  Object.assign(globalThis, { document: { documentElement } })
})

afterEach(async () => {
  await act(async () => setLocaleChoice('auto'))
  Reflect.deleteProperty(globalThis, 'document')
})

it.each(['/sign-in', '/complete-name', '/re-auth'])(
  'shows the landing page for %s, a screen of the app',
  async url => {
    await openWebsite(url)
    expect(screen.getByText('landing page')).toBeOnTheScreen()
  }
)

it.each(['/', '/privacy-policy'])(
  'declares the language that %s is shown in',
  async url => {
    setLocaleChoice('uk')
    await openWebsite(url)
    expect(documentElement.lang).toBe('uk')

    await act(async () => setLocaleChoice('en'))
    expect(documentElement.lang).toBe('en')
  }
)
