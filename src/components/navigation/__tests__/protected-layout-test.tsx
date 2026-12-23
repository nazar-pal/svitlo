import { act, fireEvent, screen } from '@testing-library/react-native'
import { router, Stack } from 'expo-router'
import { renderRouter } from 'expo-router/testing-library'
import type { ReactNode } from 'react'
import { Pressable, Text } from 'react-native'

import * as protectedLayout from '@/app/(protected)/_layout.native'
import { ok } from '@/data/shared/result'
import { useSheetForm } from '@/lib/hooks/forms'

jest.mock('@expo/ui/swift-ui', () => ({ Host: () => null, Button: () => null }))
jest.mock('expo-glass-effect', () => ({ isLiquidGlassAvailable: () => true }))
jest.mock('@/components/re-auth-banner', () => ({ ReAuthBanner: () => null }))
jest.mock('@/lib/haptics', () => ({ notifySuccess: jest.fn() }))
jest.mock('@/lib/auth/session', () => ({
  useAuthSession: () => ({ identity: { userId: 'user-1' } })
}))
jest.mock('@/lib/organization/use-selected-org', () => ({
  SelectedOrgProvider: ({ children }: { children: ReactNode }) => children
}))
jest.mock('@/lib/powersync', () => ({
  PowerSyncProvider: ({ children }: { children: ReactNode }) => children
}))

const mutate = jest.fn()

function Sheet() {
  const { submit } = useSheetForm({
    initial: { name: '' },
    build: values => ({ ok: true, data: values }),
    mutate
  })
  return <Pressable testID="save" onPress={() => submit()} />
}

const SHEETS = [
  're-auth',
  'generator/create',
  'generator/[id]/settings',
  'generator/[id]/activity',
  'generator/[id]/maintenance',
  'generator/[id]/log-session',
  'generator/[id]/template-details',
  'generator/[id]/edit-template',
  'generator/[id]/create-template',
  'generator/[id]/record-maintenance',
  'activity/edit-session',
  'activity/edit-maintenance',
  'organization/[id]/invite',
  'organization/[id]/rename'
]

function openApp(initialUrl: string) {
  return renderRouter(
    {
      _layout: () => <Stack />,
      '(protected)/_layout': protectedLayout,
      '(protected)/(drawer)/index': () => <Text>home</Text>,
      ...Object.fromEntries(SHEETS.map(name => [`(protected)/${name}`, Sheet]))
    },
    { initialUrl }
  )
}

describe('a sheet that a deep link opened first', () => {
  beforeEach(() => mutate.mockReset().mockResolvedValue(ok))

  it('closes to the home screen after a save', async () => {
    await openApp('/generator/gen-1/log-session')
    expect(screen).toHavePathname('/generator/gen-1/log-session')

    await fireEvent.press(screen.getByTestId('save'))

    expect(mutate).toHaveBeenCalledTimes(1)
    expect(screen).toHavePathname('/')
    expect(screen.getByText('home')).toBeOnTheScreen()
  })

  it('closes to the home screen when everything is dismissed', async () => {
    await openApp('/generator/gen-1/settings')
    await act(async () => router.dismissAll())

    expect(screen).toHavePathname('/')
  })
})
