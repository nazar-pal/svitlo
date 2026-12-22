import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native')
  const Animated = { View }
  class Keyframe {
    duration() {
      return this
    }
  }
  return { __esModule: true, default: Animated, Keyframe }
})

jest.mock('heroui-native', () => {
  const { Pressable, Text, View } = jest.requireActual('react-native')
  function Dialog({
    isOpen,
    children
  }: {
    isOpen: boolean
    onOpenChange?: (open: boolean) => void
    children: React.ReactNode
  }) {
    return isOpen ? <View>{children}</View> : null
  }
  function DialogPortal({ children }: { children: React.ReactNode }) {
    return <View>{children}</View>
  }
  function DialogOverlay({ children }: { children: React.ReactNode }) {
    return <View>{children}</View>
  }
  function DialogContent({ children }: { children: React.ReactNode }) {
    return <View>{children}</View>
  }
  function DialogClose() {
    return null
  }
  function DialogTitle({ children }: { children: React.ReactNode }) {
    return <Text>{children}</Text>
  }
  function DialogDescription({ children }: { children: React.ReactNode }) {
    return <Text>{children}</Text>
  }
  Dialog.Portal = DialogPortal
  Dialog.Overlay = DialogOverlay
  Dialog.Content = DialogContent
  Dialog.Close = DialogClose
  Dialog.Title = DialogTitle
  Dialog.Description = DialogDescription
  function Button({
    children,
    onPress,
    testID,
    isDisabled
  }: {
    children: React.ReactNode
    onPress?: () => void
    testID?: string
    isDisabled?: boolean
    variant?: string
    size?: string
  }) {
    return (
      <Pressable testID={testID} disabled={isDisabled} onPress={onPress}>
        <Text>{children}</Text>
      </Pressable>
    )
  }
  return {
    Dialog,
    Button,
    useToast: () => ({ toast: { show: jest.fn() } })
  }
})

jest.mock('expo-blur', () => ({ BlurView: 'BlurView' }))

jest.mock('@/data/client/mutations', () => ({
  acceptInvitation: jest.fn(),
  declineInvitation: jest.fn()
}))

jest.mock('@/data/client/queries', () => ({
  getInvitationsByEmail: jest.fn()
}))

jest.mock('@/lib/hooks/use-pending-invitations', () => ({
  usePendingInvitations: jest.fn()
}))

jest.mock('@/lib/organization/use-selected-org', () => ({
  useSelectedOrg: jest.fn()
}))

jest.mock('@/lib/alerts', () => ({
  runMutation: jest.fn()
}))

jest.mock('@/lib/haptics', () => ({
  notifySuccess: jest.fn(),
  notifyWarning: jest.fn()
}))

jest.mock('@/lib/powersync', () => ({
  useLocalUser: jest.fn(),
  useLocalUserId: jest.fn()
}))

import { acceptInvitation, declineInvitation } from '@/data/client/mutations'
import { getInvitationsByEmail } from '@/data/client/queries'
import { runMutation } from '@/lib/alerts'
import {
  usePendingInvitations,
  type InvitationDetails
} from '@/lib/hooks/use-pending-invitations'
import { useSelectedOrg } from '@/lib/organization/use-selected-org'
import { useLocalUser, useLocalUserId } from '@/lib/powersync'

import { InvitationDialog } from '../invitation-dialog'

const acceptInvitationMock = acceptInvitation as jest.Mock
const declineInvitationMock = declineInvitation as jest.Mock
const runMutationMock = runMutation as jest.Mock
const getInvitationsByEmailMock = getInvitationsByEmail as jest.Mock
const usePendingInvitationsMock = usePendingInvitations as jest.Mock
const useSelectedOrgMock = useSelectedOrg as jest.Mock
const setSelectedOrgId = jest.fn()
const useLocalUserMock = useLocalUser as jest.Mock
const useLocalUserIdMock = useLocalUserId as jest.Mock

const invitationOne: InvitationDetails = {
  id: 'inv-1',
  orgName: 'Acme',
  inviterName: 'Alice'
}

const invitationTwo: InvitationDetails = {
  id: 'inv-2',
  orgName: 'Globex',
  inviterName: 'Bob'
}

beforeEach(() => {
  jest.resetAllMocks()
  useLocalUserMock.mockReturnValue({ id: 'user-1', email: 'me@example.com' })
  useLocalUserIdMock.mockReturnValue('user-1')
  usePendingInvitationsMock.mockReturnValue([invitationOne, invitationTwo])
  getInvitationsByEmailMock.mockResolvedValue([
    { id: 'inv-1', organizationId: 'org-1' },
    { id: 'inv-2', organizationId: 'org-2' }
  ])
  useSelectedOrgMock.mockReturnValue({ setSelectedOrgId })
  acceptInvitationMock.mockResolvedValue({ ok: true })
  declineInvitationMock.mockResolvedValue({ ok: true })
  runMutationMock.mockImplementation(async (mutation, options) => {
    const result = await mutation()
    if (!result.ok) return false
    await options?.onSuccess?.()
    return true
  })
})

describe('InvitationDialog', () => {
  it('renders title and description from the first invitation', async () => {
    const { getByText } = await render(
      <InvitationDialog invitationIds={['inv-1']} onClose={() => {}} />
    )
    expect(getByText(/Acme/)).toBeTruthy()
    expect(getByText(/Alice/)).toBeTruthy()
  })

  it('calls acceptInvitation with userId, userEmail, invitation id', async () => {
    const onClose = jest.fn()
    const { getByTestId } = await render(
      <InvitationDialog invitationIds={['inv-1']} onClose={onClose} />
    )
    await fireEvent.press(getByTestId('invitation-accept'))
    await waitFor(() => {
      expect(acceptInvitationMock).toHaveBeenCalledWith(
        'user-1',
        'me@example.com',
        'inv-1'
      )
    })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('calls declineInvitation with userEmail and invitation id', async () => {
    const onClose = jest.fn()
    const { getByTestId } = await render(
      <InvitationDialog invitationIds={['inv-1']} onClose={onClose} />
    )
    await fireEvent.press(getByTestId('invitation-decline'))
    await waitFor(() => {
      expect(declineInvitationMock).toHaveBeenCalledWith(
        'me@example.com',
        'inv-1'
      )
    })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('selects the organization that was joined', async () => {
    const { getByTestId } = await render(
      <InvitationDialog invitationIds={['inv-2']} onClose={() => {}} />
    )
    await fireEvent.press(getByTestId('invitation-accept'))
    await waitFor(() => expect(setSelectedOrgId).toHaveBeenCalledWith('org-2'))
  })

  it('shows an inviter name that syncs after the dialog has opened', async () => {
    usePendingInvitationsMock.mockReturnValue([
      { ...invitationOne, inviterName: 'Unknown' }
    ])
    const { getByText, queryByText, rerender } = await render(
      <InvitationDialog invitationIds={['inv-1']} onClose={() => {}} />
    )
    expect(getByText(/Unknown/)).toBeTruthy()

    usePendingInvitationsMock.mockReturnValue([invitationOne])
    await rerender(
      <InvitationDialog invitationIds={['inv-1']} onClose={() => {}} />
    )
    expect(getByText(/Alice/)).toBeTruthy()
    expect(queryByText(/Unknown/)).toBeNull()
  })

  it('closes when its only invitation is cancelled, and stays closed for a later one', async () => {
    const { getByText, queryByTestId, rerender } = await render(
      <InvitationDialog invitationIds={['inv-1']} onClose={() => {}} />
    )
    expect(getByText(/Acme/)).toBeTruthy()

    usePendingInvitationsMock.mockReturnValue([])
    await rerender(
      <InvitationDialog invitationIds={['inv-1']} onClose={() => {}} />
    )
    expect(queryByTestId('invitation-accept')).toBeNull()

    usePendingInvitationsMock.mockReturnValue([invitationTwo])
    await rerender(
      <InvitationDialog invitationIds={['inv-1']} onClose={() => {}} />
    )
    expect(queryByTestId('invitation-accept')).toBeNull()
  })

  describe('with several invitations', () => {
    beforeEach(() => jest.useFakeTimers())
    afterEach(() => jest.useRealTimers())

    it('advances after an answer and ignores a second tap until the next one has settled', async () => {
      const onClose = jest.fn()
      const { getByText, getByTestId, queryByText } = await render(
        <InvitationDialog
          invitationIds={['inv-1', 'inv-2']}
          onClose={onClose}
        />
      )
      expect(getByText(/Acme/)).toBeTruthy()

      await fireEvent.press(getByTestId('invitation-accept'))
      expect(getByText(/Globex/)).toBeTruthy()
      expect(getByText(/Bob/)).toBeTruthy()
      expect(queryByText(/Acme/)).toBeNull()

      await fireEvent.press(getByTestId('invitation-accept'))
      expect(acceptInvitationMock).toHaveBeenCalledTimes(1)

      await act(async () => {
        jest.advanceTimersByTime(300)
      })
      await fireEvent.press(getByTestId('invitation-decline'))
      expect(declineInvitationMock).toHaveBeenCalledWith(
        'me@example.com',
        'inv-2'
      )
      expect(onClose).toHaveBeenCalledTimes(1)
    })
  })
})
