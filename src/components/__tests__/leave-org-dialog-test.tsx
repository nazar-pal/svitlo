import { fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'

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
    isDisabled
  }: {
    children: React.ReactNode
    onPress?: () => void
    isDisabled?: boolean
  }) {
    return (
      <Pressable
        disabled={isDisabled}
        onPress={() => !isDisabled && onPress?.()}
      >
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

jest.mock('@/data/client/mutations', () => ({ leaveOrganization: jest.fn() }))

jest.mock('@/data/client/queries', () => ({ getOrganization: jest.fn() }))

jest.mock('@/lib/alerts', () => ({ runMutation: jest.fn() }))

jest.mock('@/lib/hooks/use-drizzle-query', () => ({
  useDrizzleQuery: () => ({ data: [{ name: 'Acme' }] })
}))

jest.mock('@/lib/powersync', () => ({ useLocalUserId: () => 'user-1' }))

import { runMutation } from '@/lib/alerts'

import { LeaveOrgDialog } from '../leave-org-dialog'

const runMutationMock = runMutation as jest.Mock

beforeEach(() => runMutationMock.mockReset())

describe('LeaveOrgDialog', () => {
  it('ignores a second tap while leaving is in flight', async () => {
    runMutationMock.mockReturnValue(new Promise(() => {}))
    const { getByText } = await render(
      <LeaveOrgDialog orgId="org-1" onClose={() => {}} />
    )
    await fireEvent.press(getByText('Leave'))
    await fireEvent.press(getByText('Leave'))
    expect(runMutationMock).toHaveBeenCalledTimes(1)
  })

  it('closes after leaving', async () => {
    runMutationMock.mockImplementation(async (_mutation, options) => {
      await options.onSuccess()
      return true
    })
    const onClose = jest.fn()
    const onLeft = jest.fn()
    const { getByText } = await render(
      <LeaveOrgDialog orgId="org-1" onClose={onClose} onLeft={onLeft} />
    )
    await fireEvent.press(getByText('Leave'))
    await waitFor(() => expect(onLeft).toHaveBeenCalledTimes(1))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
