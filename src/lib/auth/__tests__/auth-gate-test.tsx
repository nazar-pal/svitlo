import { act, fireEvent, screen } from '@testing-library/react-native'
import { router, Stack } from 'expo-router'
import { renderRouter } from 'expo-router/testing-library'
import type { ReactNode } from 'react'
import { Text } from 'react-native'

jest.mock('@expo/ui/swift-ui', () => {
  const { Pressable } =
    jest.requireActual<typeof import('react-native')>('react-native')
  return {
    Host: ({ children }: { children: ReactNode }) => children,
    Button: ({ label, onPress }: { label: string; onPress: () => void }) => (
      <Pressable accessibilityLabel={label} onPress={onPress} />
    )
  }
})
const mockPhase = {
  current: 'anonymous' as AuthPhase,
  listeners: new Set<() => void>()
}
jest.mock('../session', () => {
  const { useSyncExternalStore } =
    jest.requireActual<typeof import('react')>('react')
  return {
    useAuthSession: () => ({
      phase: useSyncExternalStore(
        listener => {
          mockPhase.listeners.add(listener)
          return () => mockPhase.listeners.delete(listener)
        },
        () => mockPhase.current
      )
    })
  }
})

import NativeWebLayout from '@/app/(web)/_layout.native'
import NativeIndex from '@/app/(web)/index.native'
import PrivacyPolicyPage from '@/screens/privacy-policy/index.native'

import { AuthGate } from '../auth-gate'
import type { AuthPhase } from '../session/types'

async function setPhase(phase: AuthPhase) {
  await act(async () => {
    mockPhase.current = phase
    mockPhase.listeners.forEach(notify => notify())
  })
}

async function openApp(phase: AuthPhase, initialUrl: string) {
  mockPhase.current = phase
  return renderRouter(
    {
      _layout: AuthGate,
      '(auth)/_layout': () => <Stack />,
      '(auth)/sign-in': () => <Text>sign in</Text>,
      '(complete-profile)/_layout': () => <Stack />,
      '(complete-profile)/complete-name': () => <Text>your name</Text>,
      '(protected)/_layout': () => <Stack />,
      '(protected)/(drawer)/(tabs)/(home)/index': () => <Text>home</Text>,
      '(web)/_layout': NativeWebLayout,
      '(web)/index': NativeIndex,
      '(web)/privacy-policy': PrivacyPolicyPage
    },
    { initialUrl }
  )
}

// react-native crashes on DOM elements but the test renderer accepts them, so
// their names have to be checked.
const DOM_ELEMENT =
  /"type":"(?:div|button|main|section|a|p|h\d|img|span|title|meta)"/

describe('AuthGate', () => {
  it.each([
    ['anonymous', 'sign in', '/(auth)/sign-in'],
    ['authenticated', 'home', '/']
  ] as const)(
    'opens and closes the privacy policy while %s',
    async (phase, text, url) => {
      await openApp(phase, url)
      expect(screen.getByText(text)).toBeOnTheScreen()

      await act(async () => router.push('/privacy-policy'))

      expect(screen).toHavePathname('/privacy-policy')
      expect(screen.getAllByText(/Google Gemini/).length).toBeGreaterThan(0)
      expect(JSON.stringify(screen.toJSON())).not.toMatch(DOM_ELEMENT)

      await fireEvent.press(screen.getByLabelText('Close'))
      expect(screen.getByText(text)).toBeOnTheScreen()
    }
  )

  it.each([
    ['anonymous', 'sign in'],
    ['authenticated', 'home']
  ] as const)(
    'closes a privacy policy that a deep link opened while %s',
    async (phase, text) => {
      await openApp(phase, '/privacy-policy')
      expect(router.canGoBack()).toBe(false)

      await fireEvent.press(screen.getByLabelText('Close'))

      expect(await screen.findByText(text)).toBeOnTheScreen()
    }
  )

  it.each([
    ['anonymous', 'sign in'],
    ['incomplete-profile', 'your name'],
    ['authenticated', 'home']
  ] as const)('never shows the landing page while %s', async (phase, text) => {
    for (const url of ['/(web)', '/']) {
      const { unmount } = await openApp(phase, url)
      expect(await screen.findByText(text)).toBeOnTheScreen()
      expect(router.canGoBack()).toBe(false)
      await unmount()
    }
  })

  it('switches groups when the user signs in and out', async () => {
    await openApp('anonymous', '/')
    for (const [phase, text] of [
      ['incomplete-profile', 'your name'],
      ['authenticated', 'home'],
      ['anonymous', 'sign in']
    ] as const) {
      await setPhase(phase)
      expect(await screen.findByText(text)).toBeOnTheScreen()
    }
  })
})
