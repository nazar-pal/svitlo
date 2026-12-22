import { render, screen } from '@testing-library/react-native'

import { storage } from '@/lib/storage'

import type { HeroCardItem } from '../components/hero-card'
import HomeScreen from '../screen'

let mockItems: { generator: { id: string } }[] = []
let mockUserOrgs = [{ id: 'org-1' }]
const mockScreenOptions = jest.fn()
jest.mock('../lib/use-home-data', () => ({
  useHomeData: () => ({
    userId: 'user-1',
    userOrgs: mockUserOrgs,
    selectedOrgId: 'org-1',
    isOrgsLoading: false,
    admin: false,
    items: mockItems
  })
}))
jest.mock('expo-router', () => ({
  Stack: {
    Screen: (props: { options: object }) => {
      mockScreenOptions(props.options)
      return null
    }
  },
  useIsFocused: () => true,
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ push: jest.fn() })
}))
jest.mock('@expo/ui/swift-ui', () => ({}))
jest.mock('@expo/ui/swift-ui/modifiers', () => ({}))
jest.mock('react-native-screens/experimental', () => {
  const { View } = jest.requireActual('react-native')
  return { SafeAreaView: View }
})
jest.mock('react-native-worklets', () => ({ scheduleOnRN: jest.fn() }))
jest.mock('react-native-reanimated', () => {
  const { FlatList } = jest.requireActual('react-native')
  return {
    __esModule: true,
    default: { FlatList },
    scrollTo: jest.fn(),
    useAnimatedRef: () => ({ current: null }),
    useAnimatedScrollHandler: () => jest.fn(),
    useSharedValue: (value: number) => ({ value })
  }
})
jest.mock('@/lib/haptics', () => ({ impactLight: jest.fn() }))
jest.mock('@/components/empty-state', () => ({ EmptyState: () => null }))
jest.mock('@/components/navigation/no-organizations-state', () => {
  const { View } = jest.requireActual('react-native')
  return { NoOrganizationsState: () => <View testID="no-organizations" /> }
})
jest.mock('../components/home-actions-menu', () => ({
  HomeActionsMenu: () => null
}))
jest.mock('../components/animated-header-title', () => ({
  AnimatedHeaderTitle: () => null
}))
jest.mock('../components/page-indicator', () => ({ PageIndicator: () => null }))
jest.mock('../components/hero-card', () => {
  const { Text } = jest.requireActual('react-native')
  return {
    HeroCard: (props: {
      item: HeroCardItem
      isCurrent: boolean
      isActive: boolean
    }) =>
      props.isCurrent ? (
        <Text testID={props.isActive ? 'active-card' : 'paused-card'}>
          {props.item.generator.id}
        </Text>
      ) : null
  }
})

function setOrder(...ids: string[]) {
  mockItems = ids.map(id => ({
    generator: { id, title: id },
    statusInfo: { status: 'available' }
  }))
}

beforeEach(() => {
  storage.remove('last-home-generator')
  mockUserOrgs = [{ id: 'org-1' }]
  mockScreenOptions.mockClear()
})

it('runs the timer and pulse on one of the looped copies only', async () => {
  setOrder('a', 'b')
  await render(<HomeScreen />)
  expect(screen.getAllByTestId('active-card')).toHaveLength(1)
})

it('keeps the same generator on screen when the order changes', async () => {
  storage.set('last-home-generator', 'b')
  setOrder('a', 'b', 'c')
  const { rerender } = await render(<HomeScreen />)
  expect(screen.getByTestId('active-card')).toHaveTextContent('b')

  setOrder('a', 'c', 'b')
  await rerender(<HomeScreen />)
  expect(screen.getByTestId('active-card')).toHaveTextContent('b')
})

it.each([undefined, 'generator-of-another-org'])(
  'keeps the first generator on screen when another sorts before it (stored: %s)',
  async stored => {
    if (stored) storage.set('last-home-generator', stored)
    setOrder('a')
    const { rerender } = await render(<HomeScreen />)
    expect(screen.getByTestId('active-card')).toHaveTextContent('a')

    setOrder('q', 'a')
    await rerender(<HomeScreen />)
    expect(screen.getByTestId('active-card')).toHaveTextContent('a')
    // Only a swipe is remembered across launches.
    expect(storage.getString('last-home-generator')).toBe(stored)
  }
)

it('offers to create or join an organization, with the header still shown', async () => {
  mockUserOrgs = []
  setOrder()
  await render(<HomeScreen />)
  expect(screen.getByTestId('home-screen')).toBeOnTheScreen()
  expect(screen.getByTestId('no-organizations')).toBeOnTheScreen()
  expect(mockScreenOptions).not.toHaveBeenCalledWith(
    expect.objectContaining({ headerShown: false })
  )
})
