import { act, fireEvent, render, screen } from '@testing-library/react-native'
import React from 'react'

interface MockHeaderOptions {
  headerSearchBarOptions?: {
    onChangeText: (event: { nativeEvent: { text: string } }) => void
  }
}
let mockHeaderOptions: MockHeaderOptions = {}
let mockSelectedOrgId: string | null = null

jest.mock('expo-router', () => ({
  Stack: {
    Screen: ({ options }: { options: MockHeaderOptions }) => {
      mockHeaderOptions = options
      return null
    }
  },
  useRouter: () => ({})
}))

jest.mock('heroui-native', () => {
  const { Pressable, Text, View } = jest.requireActual('react-native')
  return {
    Button: ({
      children,
      ...props
    }: {
      children: React.ReactNode
      onPress: () => void
      testID?: string
    }) => (
      <Pressable {...props}>
        <Text>{children}</Text>
      </Pressable>
    ),
    Chip: Text,
    ListGroup: Object.assign(View, {
      Item: View,
      ItemPrefix: View,
      ItemContent: View,
      ItemTitle: Text,
      ItemDescription: Text
    }),
    Separator: () => null,
    useThemeColor: () => 'black'
  }
})

jest.mock('@/components/create-org-dialog', () => ({
  CreateOrgDialog: jest.fn(() => null)
}))

jest.mock('@/components/navigation/header-submit-button', () => ({
  HeaderSubmitButton: () => null
}))

jest.mock('@/components/navigation/pending-invitations-section', () => {
  const { Text } = jest.requireActual('react-native')
  return { PendingInvitationsSection: () => <Text>Pending invitations</Text> }
})

jest.mock('@/data/client/mutations', () => ({}))

// Query builders return the rows themselves, and `useDrizzleQuery` passes them on.
jest.mock('@/data/client/queries', () => ({
  getAllUsers: () => [
    { id: 'user-1', name: 'Olena', email: 'olena@test.com' },
    { id: 'user-2', name: 'Bohdan', email: 'bohdan@test.com' }
  ],
  getOrganization: (id: string) => [{ id, adminUserId: 'user-1' }],
  getOrgInvitations: () => [],
  getOrgMembers: () => [{ id: 'member-2', userId: 'user-2' }]
}))

jest.mock('@/data/client/use-policy', () => ({
  isPolicyAllowed: () => false,
  policies: { invitations: {}, members: {} },
  usePolicy: jest.fn()
}))

jest.mock('@/lib/alerts', () => ({}))

jest.mock('@/lib/hooks/use-drizzle-query', () => ({
  useDrizzleQuery: (rows: object[] = []) => ({ data: rows })
}))

jest.mock('@/lib/organization/use-selected-org', () => ({
  useSelectedOrg: () => ({ selectedOrgId: mockSelectedOrgId })
}))

jest.mock('@/lib/organization/use-user-orgs', () => ({
  useUserOrgs: jest.fn()
}))

jest.mock('@/lib/powersync', () => ({ useLocalUserId: () => 'user-1' }))

import { CreateOrgDialog } from '@/components/create-org-dialog'
import { useUserOrgs } from '@/lib/organization/use-user-orgs'

import MembersScreen from '../screen'

const CreateOrgDialogMock = CreateOrgDialog as jest.Mock
const useUserOrgsMock = useUserOrgs as jest.Mock

beforeEach(() => {
  mockSelectedOrgId = null
})

describe('MembersScreen without an organization', () => {
  it('offers to create one and lists pending invitations', async () => {
    useUserOrgsMock.mockReturnValue({ isOrgsLoading: false })
    const { getByTestId, getByText } = await render(<MembersScreen />)

    expect(getByText('Pending invitations')).toBeTruthy()
    await fireEvent.press(getByTestId('no-organizations-action'))
    expect(CreateOrgDialogMock.mock.lastCall[0].isOpen).toBe(true)
  })

  it('does not claim there is none while organizations are loading', async () => {
    useUserOrgsMock.mockReturnValue({ isOrgsLoading: true })
    const { queryByTestId } = await render(<MembersScreen />)
    expect(queryByTestId('no-organizations')).toBeNull()
  })
})

describe('MembersScreen search', () => {
  function search(text: string) {
    return act(() =>
      mockHeaderOptions.headerSearchBarOptions?.onChangeText({
        nativeEvent: { text }
      })
    )
  }

  beforeEach(() => {
    mockSelectedOrgId = 'org-1'
    useUserOrgsMock.mockReturnValue({ isOrgsLoading: false })
  })

  it('filters the members and keeps the filter in another organization', async () => {
    const { rerender } = await render(<MembersScreen />)
    expect(screen.getByText('Olena')).toBeTruthy()

    await search('boh')
    expect(screen.getByText('Bohdan')).toBeTruthy()
    expect(screen.queryByText('Olena')).toBeNull()

    mockSelectedOrgId = 'org-2'
    await rerender(<MembersScreen />)
    expect(screen.queryByText('Olena')).toBeNull()
  })

  it('starts empty again after the search bar was removed', async () => {
    const { rerender } = await render(<MembersScreen />)
    await search('nobody')
    expect(screen.queryByText('Olena')).toBeNull()

    mockSelectedOrgId = null
    await rerender(<MembersScreen />)
    expect(mockHeaderOptions.headerSearchBarOptions).toBeUndefined()

    mockSelectedOrgId = 'org-1'
    await rerender(<MembersScreen />)
    expect(screen.getByText('Olena')).toBeTruthy()
    expect(screen.getByText('Bohdan')).toBeTruthy()
  })
})
