import { act, fireEvent, screen } from '@testing-library/react-native'
import { router, Stack } from 'expo-router'
import { renderRouter } from 'expo-router/testing-library'
import type { ReactNode } from 'react'
import { Pressable, Text, TextInput } from 'react-native'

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

// Set before the first render, because expo-router keeps its own copy of the module.
const addLinkListener = jest.spyOn(
  jest.requireMock<typeof import('expo-linking')>('expo-linking'),
  'addEventListener'
)

const mutate = jest.fn()

function Sheet() {
  const { submit, bind } = useSheetForm({
    initial: { name: '' },
    build: values => ({ ok: true, data: values }),
    mutate
  })
  const name = bind.text('name')
  return (
    <>
      <TextInput
        testID="name"
        value={name.value}
        onChangeText={name.onChangeText}
      />
      <Pressable testID="save" onPress={() => submit()} />
    </>
  )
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

describe('a link to another row while a form is open', () => {
  async function openLink(path: string) {
    const [, onLink] = addLinkListener.mock.lastCall!
    await act(async () => onLink({ url: `svitlo:/${path}` }))
  }

  it.each([
    '/activity/edit-session?sessionId=',
    '/activity/edit-maintenance?recordId=',
    '/generator/gen-1/edit-template?templateId=',
    '/generator/gen-1/record-maintenance?templateId='
  ])('opens a sheet of its own: %s', async link => {
    await openApp(`${link}a`)
    await fireEvent.changeText(screen.getByTestId('name'), 'typed for a')

    await openLink(`${link}b`)
    expect(screen).toHavePathnameWithParams(`${link}b`)
    expect(screen.getByTestId('name')).toHaveDisplayValue('')

    await openLink(`${link}a`)
    expect(screen).toHavePathnameWithParams(`${link}a`)
    expect(screen.getByTestId('name')).toHaveDisplayValue('typed for a')
  })
})
