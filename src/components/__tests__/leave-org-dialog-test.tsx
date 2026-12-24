import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'

jest.mock(
  'heroui-native',
  () => jest.requireActual('./mock-dialog').mockDialogModule
)

jest.mock('expo-blur', () => ({ BlurView: 'BlurView' }))

jest.mock('@/data/client/mutations', () => ({ leaveOrganization: jest.fn() }))

jest.mock('@/data/client/queries', () => ({ getOrganization: jest.fn() }))

jest.mock('@/lib/alerts', () => ({ runMutation: jest.fn() }))

jest.mock('@/lib/hooks/use-drizzle-query', () => ({
  useDrizzleQuery: () => ({ data: [{ name: 'Acme' }] })
}))

jest.mock('@/lib/powersync', () => ({ useLocalUserId: () => 'user-1' }))

import { leaveOrganization } from '@/data/client/mutations'
import { runMutation } from '@/lib/alerts'
import { setLocaleChoice } from '@/lib/i18n'

import { LeaveOrgDialog } from '../leave-org-dialog'

const runMutationMock = runMutation as jest.Mock

beforeEach(() => runMutationMock.mockReset())

afterEach(async () => {
  await act(async () => setLocaleChoice('en'))
})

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
    runMutationMock.mockImplementation(async (mutation, options) => {
      await mutation()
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
    expect(leaveOrganization).toHaveBeenCalledWith('user-1', 'org-1')
  })

  it('names the close button in the app language', async () => {
    setLocaleChoice('uk')
    const { getByLabelText } = await render(
      <LeaveOrgDialog orgId="org-1" onClose={() => {}} />
    )
    expect(getByLabelText('Закрити')).toBeTruthy()
  })
})
