import { fireEvent, render } from '@testing-library/react-native'
import React from 'react'

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({}),
  useRouter: () => ({})
}))

jest.mock('heroui-native', () => {
  const { Pressable, Text } = jest.requireActual('react-native')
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

jest.mock('@/data/client/queries', () => ({ getAllUsers: jest.fn() }))

jest.mock('@/data/client/use-policy', () => ({
  isPolicyAllowed: () => false,
  policies: { invitations: {}, members: {} },
  usePolicy: jest.fn()
}))

jest.mock('@/lib/alerts', () => ({}))

jest.mock('@/lib/hooks/use-drizzle-query', () => ({
  useDrizzleQuery: () => ({ data: [] })
}))

jest.mock('@/lib/organization/use-selected-org', () => ({
  useSelectedOrg: () => ({ selectedOrgId: null })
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
