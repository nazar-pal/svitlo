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

jest.mock('expo-crypto', () => ({ randomUUID: () => 'org-new' }))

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

jest.mock('@/lib/haptics', () => ({ notifySuccess: jest.fn() }))

jest.mock('@/lib/organization/use-selected-org', () => ({
  useSelectedOrg: jest.fn()
}))

jest.mock('@/lib/powersync', () => ({ useLocalUser: () => ({ id: 'user-1' }) }))

import { createOrganization } from '@/data/client/mutations'
import { useSelectedOrg } from '@/lib/organization/use-selected-org'

import { CreateOrgDialog } from '../create-org-dialog'

const createOrganizationMock = createOrganization as jest.Mock
const useSelectedOrgMock = useSelectedOrg as jest.Mock

const setSelectedOrgId = jest.fn()

async function submitName(name: string, onClose: () => void) {
  const { getByTestId } = await render(
    <CreateOrgDialog isOpen onClose={onClose} />
  )
  await fireEvent.changeText(getByTestId('create-org-name-input'), name)
  await fireEvent.press(getByTestId('create-org-submit'))
}

beforeEach(() => {
  jest.clearAllMocks()
  useSelectedOrgMock.mockReturnValue({ setSelectedOrgId })
})

describe('CreateOrgDialog', () => {
  it('selects the organization it created', async () => {
    createOrganizationMock.mockResolvedValue({ ok: true })
    const onClose = jest.fn()
    await submitName('Workshop', onClose)

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(createOrganizationMock).toHaveBeenCalledWith('user-1', 'org-new', {
      name: 'Workshop'
    })
    expect(setSelectedOrgId).toHaveBeenCalledWith('org-new')
  })

  it('stays open and keeps the selection when the organization is refused', async () => {
    createOrganizationMock.mockResolvedValue({
      ok: false,
      error: { code: 'ORGANIZATION_NOT_FOUND' }
    })
    const onClose = jest.fn()
    await submitName('Workshop', onClose)

    await waitFor(() => expect(createOrganizationMock).toHaveBeenCalled())
    expect(setSelectedOrgId).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })
})
