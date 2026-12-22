import { fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'

jest.mock('react-native-keyboard-controller', () => {
  const { View } = jest.requireActual('react-native')
  return {
    KeyboardAvoidingView: ({ children }: { children: React.ReactNode }) => (
      <View>{children}</View>
    )
  }
})

jest.mock(
  'heroui-native',
  () => jest.requireActual('./mock-dialog').mockDialogModule
)

jest.mock('expo-blur', () => ({ BlurView: 'BlurView' }))

jest.mock('@/components/form/form-field', () => {
  const { TextInput } = jest.requireActual('react-native')
  return {
    FormField: ({
      binding,
      testID
    }: {
      binding: { value: string; onChangeText: (text: string) => void }
      testID: string
    }) => (
      <TextInput
        testID={testID}
        value={binding.value}
        onChangeText={binding.onChangeText}
      />
    )
  }
})

jest.mock('@/components/form-error', () => ({ FormError: () => null }))

jest.mock('@/data/client/mutations', () => ({ createOrganization: jest.fn() }))

jest.mock('@/data/client/queries', () => ({ getAllOrganizations: jest.fn() }))

jest.mock('@/lib/haptics', () => ({ notifySuccess: jest.fn() }))

jest.mock('@/lib/organization/use-selected-org', () => ({
  useSelectedOrg: jest.fn()
}))

jest.mock('@/lib/powersync', () => ({ useLocalUser: () => ({ id: 'user-1' }) }))

import { createOrganization } from '@/data/client/mutations'
import { getAllOrganizations } from '@/data/client/queries'
import { useSelectedOrg } from '@/lib/organization/use-selected-org'

import { CreateOrgDialog } from '../create-org-dialog'

const createOrganizationMock = createOrganization as jest.Mock
const getAllOrganizationsMock = getAllOrganizations as jest.Mock
const useSelectedOrgMock = useSelectedOrg as jest.Mock

describe('CreateOrgDialog', () => {
  it('selects the organization it created, not an older one of the same name', async () => {
    const setSelectedOrgId = jest.fn()
    useSelectedOrgMock.mockReturnValue({ setSelectedOrgId })

    const orgs = [{ id: 'org-old', name: 'Workshop', adminUserId: 'user-1' }]
    getAllOrganizationsMock.mockImplementation(async () => [...orgs])
    createOrganizationMock.mockImplementation(async (userId, { name }) => {
      orgs.push({ id: 'org-new', name, adminUserId: userId })
      return { ok: true }
    })

    const onClose = jest.fn()
    const { getByTestId } = await render(
      <CreateOrgDialog isOpen onClose={onClose} />
    )
    await fireEvent.changeText(getByTestId('create-org-name-input'), 'Workshop')
    await fireEvent.press(getByTestId('create-org-submit'))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(setSelectedOrgId).toHaveBeenCalledTimes(1)
    expect(setSelectedOrgId).toHaveBeenCalledWith('org-new')
  })
})
