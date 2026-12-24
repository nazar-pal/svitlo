import { fireEvent, render, screen } from '@testing-library/react-native'

// Query builders return the rows themselves, and `useDrizzleQuery` passes them on.
jest.mock('@/data/client/queries', () => ({
  getAllUsers: () => [{ id: 'user-1', name: 'Olena' }],
  getGenerator: () => [{ id: 'gen-1', organizationId: 'org-1' }],
  // No time zone, so the expected text does not depend on where the test runs.
  getGeneratorSessions: () => [
    {
      id: 'run-1',
      generatorId: 'gen-1',
      startedByUserId: 'user-1',
      stoppedByUserId: 'user-1',
      startedAt: '2026-01-15T10:00:00',
      stoppedAt: '2026-01-15T12:00:00'
    }
  ],
  getMaintenanceRecords: () => [
    {
      id: 'record-1',
      templateId: 'template-1',
      generatorId: 'gen-1',
      performedByUserId: 'user-1',
      performedAt: '2026-01-16T09:30:00',
      notes: 'Used 10W-30'
    }
  ],
  getMaintenanceTemplateSummaries: () => [
    { id: 'template-1', taskName: 'Oil change' }
  ]
}))
jest.mock('@/lib/hooks/use-drizzle-query', () => ({
  useDrizzleQuery: (rows: object[]) => ({ data: rows })
}))
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({})
}))
jest.mock('react-native-reanimated', () => {
  const { FlatList } = jest.requireActual('react-native')
  return {
    __esModule: true,
    default: { FlatList },
    LinearTransition: undefined
  }
})
jest.mock('heroui-native', () => {
  const { Text, View } = jest.requireActual('react-native')
  return {
    Chip: Text,
    ListGroup: {
      Item: View,
      ItemPrefix: View,
      ItemContent: View,
      ItemTitle: Text,
      ItemDescription: Text
    },
    Separator: () => null,
    Tabs: Object.assign(() => null, {
      List: () => null,
      Indicator: () => null,
      Trigger: () => null,
      Label: () => null
    }),
    useThemeColor: (colors: string[]) => colors
  }
})
jest.mock('@/components/navigation/header-submit-button', () => ({
  HeaderSubmitButton: () => null
}))
jest.mock('@/components/swipeable-row', () => {
  const { View } = jest.requireActual('react-native')
  return { SwipeableRow: View }
})
jest.mock('@/lib/alerts', () => ({
  confirmDeleteRecord: jest.fn(),
  confirmDeleteSession: jest.fn()
}))
const mockViewer = { userId: 'user-1', admin: false }
jest.mock('@/lib/hooks/use-authed-params', () => ({
  useAuthedParams: () => ({
    userId: mockViewer.userId,
    params: { id: 'gen-1' }
  })
}))
jest.mock('@/lib/organization/use-user-orgs', () => ({
  useUserOrgs: () => ({ isAdmin: () => mockViewer.admin })
}))

import { confirmDeleteRecord, confirmDeleteSession } from '@/lib/alerts'

import ActivityScreen from '../screen'

it('reads out everything a row shows, so similar rows can be told apart', async () => {
  await render(<ActivityScreen />)

  expect(
    screen.getByLabelText('Run · Jan 15, 10:00 · Olena · 2:00:00')
  ).toBeOnTheScreen()
  expect(
    screen.getByLabelText(
      'Maintenance · Jan 16, 09:30 · Olena · Oil change · Used 10W-30'
    )
  ).toBeOnTheScreen()
})

it.each([
  { viewer: 'the author', userId: 'user-1', admin: false, canDelete: true },
  { viewer: 'an admin', userId: 'user-2', admin: true, canDelete: true },
  { viewer: 'another member', userId: 'user-2', admin: false, canDelete: false }
])(
  'lets $viewer delete the matching entry: $canDelete',
  async ({ userId, admin, canDelete }) => {
    jest.clearAllMocks()
    Object.assign(mockViewer, { userId, admin })
    await render(<ActivityScreen />)

    await fireEvent(screen.getByLabelText(/^Run/), 'delete')
    await fireEvent(screen.getByLabelText(/^Maintenance/), 'delete')

    const calls = (id: string) => (canDelete ? [[userId, id]] : [])
    expect(jest.mocked(confirmDeleteSession).mock.calls).toEqual(calls('run-1'))
    expect(jest.mocked(confirmDeleteRecord).mock.calls).toEqual(
      calls('record-1')
    )
  }
)
