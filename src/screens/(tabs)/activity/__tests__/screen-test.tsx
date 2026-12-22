import { render, screen } from '@testing-library/react-native'

import type { ActivityItem } from '../lib/use-activity-data'

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({}),
  useScrollToTop: jest.fn()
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
    useThemeColor: (colors: string[]) => colors
  }
})
jest.mock('@/components/generator-scope-menu', () => ({
  GeneratorScopeMenu: () => null
}))
jest.mock('@/components/native-tap-overlay', () => ({
  NativeTapOverlay: ({ children }: { children: React.ReactNode }) => children
}))
jest.mock('@/components/navigation/no-organizations-state', () => ({
  NoOrganizationsState: () => null
}))
jest.mock('@/components/swipeable-row', () => {
  const { View } = jest.requireActual('react-native')
  return { SwipeableRow: View }
})
jest.mock('@/lib/alerts', () => ({}))
jest.mock('../lib/use-activity-data', () => ({ useActivityData: jest.fn() }))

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

it('reads out everything a row shows, so similar rows can be told apart', async () => {
  jest.mocked<(filter: never) => object>(useActivityData).mockReturnValue({
    userOrgs: [{ id: 'org-1' }],
    isOrgsLoading: false,
    admin: false,
    userId: 'user-1',
    items: [record, run],
    availableGenerators: [],
    effectiveScope: 'my',
    setGeneratorScope: jest.fn()
  })
  await render(<ActivityScreen />)

  expect(
    screen.getByLabelText('Run · Honda · Olena · Jan 15, 10:00 · 2:00:00')
  ).toBeOnTheScreen()
  expect(
    screen.getByLabelText(
      'Maintenance · Honda · Olena · Jan 16, 09:30 · Oil change · Used 10W-30'
    )
  ).toBeOnTheScreen()
})
