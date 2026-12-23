import {
  fireEvent,
  render,
  screen,
  within
} from '@testing-library/react-native'
import type { ComponentProps, ReactNode } from 'react'

const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('expo-router/react-navigation', () => ({ DrawerActions: {} }))
jest.mock('@expo/ui/swift-ui/modifiers', () => ({
  accessibilityLabel: jest.fn(),
  contentShape: jest.fn(),
  frame: jest.fn(),
  shapes: { rectangle: jest.fn() }
}))
jest.mock('@expo/ui/swift-ui', () => {
  const { Pressable, Text, View } = jest.requireActual('react-native')
  const Container = ({ children }: { children?: ReactNode }) => (
    <View>{children}</View>
  )
  return {
    Host: Container,
    Menu: Container,
    Image: () => null,
    Button: (props: { label: string; onPress: () => void }) => (
      <Pressable onPress={props.onPress}>
        <Text>{props.label}</Text>
      </Pressable>
    )
  }
})
jest.mock('heroui-native', () => {
  const { Pressable, Text, View } = jest.requireActual('react-native')
  return {
    ListGroup: Object.assign(View, {
      Item: Pressable,
      ItemPrefix: View,
      ItemContent: View,
      ItemTitle: Text
    }),
    Separator: () => null,
    useThemeColor: () => 'black'
  }
})
jest.mock('@/components/create-org-dialog', () => ({
  CreateOrgDialog: () => null
}))
jest.mock('@/components/delete-org-dialog', () => ({
  DeleteOrgDialog: () => null
}))
jest.mock('@/components/leave-org-dialog', () => ({
  LeaveOrgDialog: () => null
}))
jest.mock('@/lib/haptics', () => ({ selection: jest.fn() }))
jest.mock('@/lib/organization/use-selected-org', () => ({
  useSelectedOrg: () => ({
    selectedOrgId: 'org-1',
    setSelectedOrgId: jest.fn()
  })
}))
jest.mock('@/lib/organization/use-user-orgs', () => ({
  useUserOrgs: jest.fn()
}))

import { useUserOrgs } from '@/lib/organization/use-user-orgs'

import { DrawerOrgSection } from '../drawer-org-section'

const navigation = { dispatch: jest.fn() } as unknown as ComponentProps<
  typeof DrawerOrgSection
>['navigation']

function renderSection(admin: boolean) {
  ;(useUserOrgs as jest.Mock).mockReturnValue({
    userOrgs: [
      { id: 'org-1', name: 'Workshop' },
      { id: 'org-2', name: 'Office' }
    ],
    isAdmin: () => admin
  })
  return render(<DrawerOrgSection navigation={navigation} />)
}

it('tells a screen reader which organization is selected', async () => {
  await renderSection(true)

  expect(screen.getByTestId('drawer-org-Workshop')).toBeSelected()
  expect(screen.getByTestId('drawer-org-Office')).not.toBeSelected()
})

it('lets an admin rename or delete the organization, but not leave it', async () => {
  await renderSection(true)

  expect(screen.getAllByText('Delete')).toHaveLength(2)
  expect(screen.queryByText('Leave')).toBeNull()

  await fireEvent.press(screen.getAllByText('Rename')[0])
  expect(mockPush).toHaveBeenCalledWith('/organization/org-1/rename')
})

it('lets a member only leave the organization', async () => {
  await renderSection(false)

  expect(screen.getAllByText('Leave')).toHaveLength(2)
  expect(screen.queryByText('Rename')).toBeNull()
  expect(screen.queryByText('Delete')).toBeNull()
})

it('keeps the menu outside the row, which would swallow its taps', async () => {
  await renderSection(true)

  const row = within(screen.getByTestId('drawer-org-Workshop'))
  expect(row.getByText('Workshop')).toBeOnTheScreen()
  expect(row.queryByText('Rename')).toBeNull()
})
