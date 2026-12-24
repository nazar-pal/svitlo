import { fireEvent, render, screen } from '@testing-library/react-native'
import type { ReactNode } from 'react'

import type { Generator } from '@/data/client/db-schema'
import { confirmDeleteGenerator } from '@/lib/alerts'

import { HomeActionsMenu } from '../home-actions-menu'

const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('@/lib/alerts', () => ({ confirmDeleteGenerator: jest.fn() }))
jest.mock('@expo/ui/swift-ui/modifiers', () => ({ labelStyle: jest.fn() }))
jest.mock('@expo/ui/swift-ui', () => {
  const { Pressable, View } = jest.requireActual('react-native')
  const Container = ({ children }: { children?: ReactNode }) => (
    <View>{children}</View>
  )
  return {
    Host: Container,
    Menu: Container,
    Divider: () => null,
    Button: (props: { testID: string; onPress: () => void }) => (
      <Pressable testID={props.testID} onPress={props.onPress} />
    )
  }
})

const generator: Generator = {
  id: 'gen-1',
  organizationId: 'org-1',
  title: 'Gen 1',
  model: 'Model A',
  description: null,
  maxConsecutiveRunHours: 8,
  requiredRestHours: 4,
  runWarningThresholdPct: 80,
  createdAt: '2026-01-01T00:00:00Z'
}

function renderMenu(admin: boolean) {
  return render(
    <HomeActionsMenu userId="user-1" admin={admin} generator={generator} />
  )
}

it.each([true, false])(
  'opens log past run and activity (admin: %s)',
  async admin => {
    await renderMenu(admin)

    await fireEvent.press(screen.getByTestId('home-action-log-run'))
    expect(mockPush).toHaveBeenLastCalledWith('/generator/gen-1/log-session')

    await fireEvent.press(screen.getByTestId('home-action-activity'))
    expect(mockPush).toHaveBeenLastCalledWith('/generator/gen-1/activity')
  }
)

it('offers management actions to admins only', async () => {
  const adminOnly = [
    'home-action-add',
    'home-action-settings',
    'home-action-maintenance',
    'home-action-delete'
  ]

  const { unmount } = await renderMenu(true)
  for (const id of adminOnly) expect(screen.getByTestId(id)).toBeOnTheScreen()
  await unmount()

  await renderMenu(false)
  for (const id of adminOnly) expect(screen.queryByTestId(id)).toBeNull()
})

it.each([
  ['home-action-add', '/generator/create'],
  ['home-action-settings', '/generator/gen-1/settings'],
  ['home-action-maintenance', '/generator/gen-1/maintenance']
])('%s opens %s', async (testID, path) => {
  await renderMenu(true)
  await fireEvent.press(screen.getByTestId(testID))
  expect(mockPush).toHaveBeenLastCalledWith(path)
})

it('asks to delete the generator on screen', async () => {
  await renderMenu(true)
  await fireEvent.press(screen.getByTestId('home-action-delete'))
  expect(confirmDeleteGenerator).toHaveBeenCalledWith(
    'user-1',
    'gen-1',
    'Gen 1'
  )
})
