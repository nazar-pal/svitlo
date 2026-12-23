import { act, render } from '@testing-library/react-native'

const mockShow = jest.fn()

jest.mock('heroui-native', () => {
  const toast = { show: (options: unknown) => mockShow(options) }
  return { useToast: () => ({ toast }) }
})

jest.mock('@/components/invitation-dialog', () => ({
  InvitationDialog: jest.fn(() => null)
}))

jest.mock('@/data/client/queries', () => ({ getInvitationsByEmail: jest.fn() }))

jest.mock('@/lib/hooks/use-drizzle-query', () => ({
  useDrizzleQuery: jest.fn()
}))

jest.mock('@/lib/powersync', () => ({ useLocalUser: jest.fn() }))

import { InvitationDialog } from '@/components/invitation-dialog'
import { useDrizzleQuery } from '@/lib/hooks/use-drizzle-query'
import { useLocalUser } from '@/lib/powersync'

import { InvitationWatcher } from '../invitation-watcher'

const useDrizzleQueryMock = useDrizzleQuery as jest.Mock
const useLocalUserMock = useLocalUser as jest.Mock
const InvitationDialogMock = InvitationDialog as jest.Mock

function setInvitations(ids: string[], isLoading = false) {
  useDrizzleQueryMock.mockReturnValue({
    data: ids.map(id => ({ id })),
    isLoading
  })
}

// Mirrors a cold start: the user row, then the invitations, load after mount.
async function launchApp(ids: string[]) {
  useLocalUserMock.mockReturnValue(null)
  setInvitations([]) // a deferred query is not loading
  const screen = await render(<InvitationWatcher />)
  useLocalUserMock.mockReturnValue({ email: 'Me@example.com' })
  setInvitations([], true)
  await screen.rerender(<InvitationWatcher />)
  setInvitations(ids)
  await screen.rerender(<InvitationWatcher />)
  return screen
}

beforeEach(() => mockShow.mockClear())

describe('InvitationWatcher', () => {
  it('announces an invitation once, not on every launch', async () => {
    const firstLaunch = await launchApp(['inv-1'])
    expect(mockShow).toHaveBeenCalledTimes(1)
    await firstLaunch.unmount()

    await launchApp(['inv-1'])
    expect(mockShow).toHaveBeenCalledTimes(1)
  })

  it('announces and opens only the invitation that is new', async () => {
    const screen = await launchApp(['inv-1'])
    setInvitations(['inv-1', 'inv-2'])
    await screen.rerender(<InvitationWatcher />)
    expect(mockShow).toHaveBeenCalledTimes(2)

    await act(async () =>
      mockShow.mock.lastCall[0].onActionPress({ hide: () => {} })
    )
    expect(InvitationDialogMock.mock.lastCall[0].invitationIds).toEqual([
      'inv-2'
    ])
  })
})
