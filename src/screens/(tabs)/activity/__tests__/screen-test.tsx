import {
  fireEvent,
  render,
  screen,
  userEvent
} from '@testing-library/react-native'

import type { ActivityItem } from '../lib/use-activity-data'

const mockPush = jest.fn()
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({ push: mockPush })
}))
jest.mock('expo-blur', () => ({ BlurView: () => null }))
jest.mock('expo-glass-effect', () => ({
  GlassView: () => null,
  isLiquidGlassAvailable: () => false
}))
jest.mock('@expo/ui/swift-ui', () => ({}))
jest.mock('@expo/ui/swift-ui/modifiers', () => ({
  pickerStyle: jest.fn(),
  tag: jest.fn()
}))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0 })
}))
jest.mock('react-native-reanimated', () => {
  const { FlatList, View } = jest.requireActual('react-native')
  return {
    __esModule: true,
    default: { FlatList, View },
    FadeIn: { duration: jest.fn() },
    LinearTransition: undefined,
    useAnimatedScrollHandler: jest.fn(),
    useAnimatedStyle: () => ({}),
    useSharedValue: () => ({})
  }
})
jest.mock('heroui-native', () => {
  const { Pressable, Text, View } = jest.requireActual('react-native')
  return {
    Chip: Text,
    ListGroup: {
      // Like the real one, takes the touch from a Pressable around it.
      Item: Pressable,
      ItemPrefix: View,
      ItemContent: View,
      ItemTitle: Text,
      ItemDescription: Text
    },
    Separator: () => null,
    useThemeColor: (colors: string[]) => colors
  }
})
jest.mock('@/components/generator-scope-menu', () => ({
  GeneratorScopeMenu: () => null
}))
// Drops the label, which the row around it already carries.
jest.mock('@/components/native-tap-overlay', () => {
  const { Pressable } = jest.requireActual('react-native')
  return {
    NativeTapOverlay: ({
      onPress,
      children
    }: {
      onPress?: () => void
      children: React.ReactNode
    }) => <Pressable onPress={onPress}>{children}</Pressable>
  }
})
jest.mock('@/components/navigation/no-organizations-state', () => ({
  NoOrganizationsState: () => null
}))
jest.mock('@/components/swipeable-row', () => {
  const { View } = jest.requireActual('react-native')
  return { SwipeableRow: View }
})
jest.mock('@/lib/alerts', () => ({
  confirmDeleteRecord: jest.fn(),
  confirmDeleteSession: jest.fn()
}))
jest.mock('../lib/use-activity-data', () => ({ useActivityData: jest.fn() }))

import { confirmDeleteRecord, confirmDeleteSession } from '@/lib/alerts'

import { useActivityData } from '../lib/use-activity-data'
import ActivityScreen from '../screen'

// No time zone, so the expected text does not depend on where the test runs.
const run: ActivityItem = {
  type: 'session',
  id: 'run-1',
  timestamp: '2026-01-15T10:00:00',
  generatorTitle: 'Honda',
  userName: 'Olena',
  duration: '2:00:00',
  isInProgress: false,
  canEdit: true,
  session: {
    id: 'run-1',
    generatorId: 'gen-1',
    startedByUserId: 'user-1',
    stoppedByUserId: 'user-1',
    startedAt: '2026-01-15T10:00:00',
    stoppedAt: '2026-01-15T12:00:00'
  }
}
const record: ActivityItem = {
  type: 'maintenance',
  id: 'record-1',
  timestamp: '2026-01-16T09:30:00',
  generatorTitle: 'Honda',
  userName: 'Olena',
  templateName: 'Oil change',
  canEdit: true,
  record: {
    id: 'record-1',
    templateId: 'template-1',
    generatorId: 'gen-1',
    performedByUserId: 'user-1',
    performedAt: '2026-01-16T09:30:00',
    notes: 'Used 10W-30'
  }
}

const RUN_LABEL = 'Run · Honda · Olena · Jan 15, 10:00 · 2:00:00'
const RECORD_LABEL =
  'Maintenance · Honda · Olena · Jan 16, 09:30 · Oil change · Used 10W-30'

function setup(items: ActivityItem[]) {
  jest.mocked<(filter: never) => object>(useActivityData).mockReturnValue({
    userOrgs: [{ id: 'org-1' }],
    isOrgsLoading: false,
    admin: false,
    userId: 'user-1',
    items,
    availableGenerators: [],
    effectiveScope: 'my',
    setGeneratorScope: jest.fn()
  })
  return render(<ActivityScreen />)
}

beforeEach(() => jest.clearAllMocks())

it('reads out everything a row shows, so similar rows can be told apart', async () => {
  await setup([record, run])

  expect(screen.getByLabelText(RUN_LABEL)).toBeOnTheScreen()
  expect(screen.getByLabelText(RECORD_LABEL)).toBeOnTheScreen()
})

it('opens the edit screen that matches the row', async () => {
  await setup([record, run])

  await userEvent.press(screen.getByText('Run'))
  expect(mockPush).toHaveBeenLastCalledWith(
    '/activity/edit-session?sessionId=run-1'
  )
  await userEvent.press(screen.getByText('Maintenance'))
  expect(mockPush).toHaveBeenLastCalledWith(
    '/activity/edit-maintenance?recordId=record-1'
  )
})

it('asks to delete the run or the record the row shows', async () => {
  await setup([record, run])

  await fireEvent(screen.getByLabelText(RUN_LABEL), 'delete')
  expect(confirmDeleteSession).toHaveBeenCalledWith('user-1', 'run-1')
  expect(confirmDeleteRecord).not.toHaveBeenCalled()

  await fireEvent(screen.getByLabelText(RECORD_LABEL), 'delete')
  expect(confirmDeleteRecord).toHaveBeenCalledWith('user-1', 'record-1')
  expect(confirmDeleteSession).toHaveBeenCalledTimes(1)
})

it('offers no actions on rows the viewer may not edit', async () => {
  await setup([
    { ...record, canEdit: false },
    { ...run, canEdit: false }
  ])

  for (const kind of ['Run', 'Maintenance'])
    await userEvent.press(screen.getByText(kind))
  for (const label of [RUN_LABEL, RECORD_LABEL])
    await fireEvent(screen.getByLabelText(label), 'delete')

  expect(mockPush).not.toHaveBeenCalled()
  expect(confirmDeleteSession).not.toHaveBeenCalled()
  expect(confirmDeleteRecord).not.toHaveBeenCalled()
})

it('says that a run is still active', async () => {
  await setup([
    { ...run, isInProgress: true, canEdit: false, duration: 'In progress' }
  ])
  expect(screen.getByText('Active')).toBeOnTheScreen()
})
