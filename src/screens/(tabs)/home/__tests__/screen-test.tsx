import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { Dimensions } from 'react-native'
import { scrollTo } from 'react-native-reanimated'

import { storage } from '@/lib/storage'

import type { HeroCardItem } from '../components/hero-card'
import HomeScreen from '../screen'

let mockItems: { generator: { id: string } }[] = []
let mockUserOrgs = [{ id: 'org-1' }]
let mockIsFocused = true
let mockAdmin = false
const mockScreenOptions = jest.fn()
const mockPush = jest.fn()
interface ScrollHandlers {
  onMomentumEnd: (event: { contentOffset: { x: number } }) => void
}
let mockScrollHandlers: ScrollHandlers
jest.mock('../lib/use-home-data', () => ({
  useHomeData: () => ({
    userId: 'user-1',
    userOrgs: mockUserOrgs,
    selectedOrgId: 'org-1',
    isOrgsLoading: false,
    admin: mockAdmin,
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
  useIsFocused: () => mockIsFocused,
  useRouter: () => ({ push: mockPush })
}))
jest.mock('@expo/ui/swift-ui', () => ({}))
jest.mock('@expo/ui/swift-ui/modifiers', () => ({}))
jest.mock('react-native-screens/experimental', () => {
  const { View } = jest.requireActual('react-native')
  return { SafeAreaView: View }
})
jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) =>
    fn(...args)
}))
jest.mock('react-native-reanimated', () => {
  const { FlatList } = jest.requireActual('react-native')
  return {
    __esModule: true,
    default: { FlatList },
    scrollTo: jest.fn(),
    useAnimatedRef: () => ({ current: null }),
    useAnimatedScrollHandler: (handlers: ScrollHandlers) => {
      mockScrollHandlers = handlers
      return jest.fn()
    },
    useSharedValue: (value: number) => ({ value })
  }
})
jest.mock('@/lib/haptics', () => ({ impactLight: jest.fn() }))
jest.mock('@/components/empty-state', () => {
  const { Pressable } = jest.requireActual('react-native')
  return {
    EmptyState: ({ onAction }: { onAction?: () => void }) =>
      onAction ? <Pressable testID="empty-action" onPress={onAction} /> : null
  }
})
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

function settleOnPage(page: number) {
  const x = page * Dimensions.get('window').width
  return act(() => mockScrollHandlers.onMomentumEnd({ contentOffset: { x } }))
}

beforeEach(() => {
  storage.remove('last-home-generator')
  mockUserOrgs = [{ id: 'org-1' }]
  mockIsFocused = true
  mockAdmin = false
  jest.mocked(scrollTo).mockClear()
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

it('returns to the last viewed generator after switching organizations and back', async () => {
  storage.set('last-home-generator', 'b')
  setOrder('a', 'b')
  const { rerender } = await render(<HomeScreen />)
  expect(screen.getByTestId('active-card')).toHaveTextContent('b')

  setOrder('x', 'y')
  await rerender(<HomeScreen />)
  expect(screen.getByTestId('active-card')).toHaveTextContent('x')

  setOrder('a', 'b')
  await rerender(<HomeScreen />)
  expect(screen.getByTestId('active-card')).toHaveTextContent('b')
})

it('shows and remembers the generator the user swipes to', async () => {
  setOrder('a', 'b')
  await render(<HomeScreen />)

  // Pages 2 and 3 are the middle copy of the looped a, b.
  await settleOnPage(2)
  expect(storage.getString('last-home-generator')).toBeUndefined()

  await settleOnPage(3)
  expect(screen.getByTestId('active-card')).toHaveTextContent('b')
  expect(storage.getString('last-home-generator')).toBe('b')
  expect(mockScreenOptions).toHaveBeenLastCalledWith(
    expect.objectContaining({ title: 'b' })
  )
})

it('pauses the timer and pulse while another tab is open', async () => {
  setOrder('a', 'b')
  const { rerender } = await render(<HomeScreen />)
  expect(screen.getByTestId('active-card')).toBeOnTheScreen()

  mockIsFocused = false
  await rerender(<HomeScreen />)
  expect(screen.getByTestId('paused-card')).toBeOnTheScreen()
  expect(screen.queryByTestId('active-card')).toBeNull()
})

it('shows an organization without generators once its data has settled', async () => {
  jest.useFakeTimers()
  try {
    setOrder()
    await render(<HomeScreen />)
    expect(screen.queryByTestId('home-screen')).toBeNull()

    await act(async () => {
      await jest.advanceTimersByTimeAsync(150)
    })
    expect(screen.getByTestId('home-screen')).toBeOnTheScreen()
  } finally {
    jest.useRealTimers()
  }
})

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

it('opens the carousel scrolled to the last viewed generator', async () => {
  storage.set('last-home-generator', 'b')
  setOrder('a', 'b')
  await render(<HomeScreen />)

  // Page 3 is generator b in the middle copy of the looped a, b.
  expect(screen.getByTestId('home-carousel').props.initialScrollIndex).toBe(3)
})

it.each([
  { settled: 1, middle: 3 },
  { settled: 4, middle: 2 }
])(
  'jumps from outer page $settled back to middle page $middle',
  async ({ settled, middle }) => {
    setOrder('a', 'b')
    await render(<HomeScreen />)
    await settleOnPage(settled)

    expect(scrollTo).toHaveBeenCalledWith(
      expect.anything(),
      middle * Dimensions.get('window').width,
      0,
      false
    )
  }
)

it('shows the plain title once only one generator is left', async () => {
  setOrder('a', 'b')
  const { rerender } = await render(<HomeScreen />)
  setOrder('a')
  await rerender(<HomeScreen />)

  expect(mockScreenOptions.mock.lastCall[0]).toMatchObject({ title: 'a' })
  expect(mockScreenOptions.mock.lastCall[0].headerTitle).toBeUndefined()
})

it.each([true, false])(
  'offers to add the first generator to admins only (admin: %s)',
  async admin => {
    jest.useFakeTimers()
    try {
      mockAdmin = admin
      setOrder()
      await render(<HomeScreen />)
      await act(async () => {
        await jest.advanceTimersByTimeAsync(150)
      })
      const action = screen.queryByTestId('empty-action')
      expect(action !== null).toBe(admin)
      if (!action) return
      await fireEvent.press(action)
      expect(mockPush).toHaveBeenCalledWith('/generator/create')
    } finally {
      jest.useRealTimers()
    }
  }
)
