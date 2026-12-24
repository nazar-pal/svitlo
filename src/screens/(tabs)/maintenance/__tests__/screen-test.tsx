import {
  fireEvent,
  render,
  screen,
  within
} from '@testing-library/react-native'
import type { ReactNode } from 'react'

import MaintenanceScreen from '../screen'
import { useMaintenanceTabData } from '../lib/use-maintenance-tab-data'

const mockPush = jest.fn()
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({ push: mockPush })
}))
jest.mock('../lib/use-maintenance-tab-data', () => ({
  useMaintenanceTabData: jest.fn()
}))
jest.mock('@/components/generator-scope-menu', () => ({
  GeneratorScopeMenu: () => null
}))
jest.mock('@/components/navigation/no-organizations-state', () => {
  const { View } = jest.requireActual('react-native')
  return { NoOrganizationsState: () => <View testID="no-organizations" /> }
})
jest.mock('@/components/native-tap-overlay', () => {
  const { Pressable } = jest.requireActual('react-native')
  return { NativeTapOverlay: Pressable }
})
jest.mock('heroui-native', () => {
  const { Pressable, Text, View } = jest.requireActual('react-native')
  return {
    Surface: View,
    Button: ({
      children,
      ...props
    }: {
      children: ReactNode
      testID?: string
    }) => (
      <Pressable {...props}>
        <Text>{children}</Text>
      </Pressable>
    ),
    useThemeColor: (colors: string | string[]) => colors
  }
})

const GENERATOR = { id: 'gen-1', title: 'Honda' }
const UPCOMING = {
  templateId: 'tmpl-1',
  generatorId: 'gen-1',
  taskName: 'Oil change',
  urgency: 'ok',
  hoursRemaining: 50,
  daysRemaining: null
}

function setup(overrides: object) {
  jest.mocked<() => object>(useMaintenanceTabData).mockReturnValue({
    userOrgs: [{ id: 'org-1' }],
    isOrgsLoading: false,
    admin: false,
    availableGenerators: [GENERATOR],
    effectiveScope: 'my',
    setGeneratorScope: jest.fn(),
    overdue: [],
    dueSoon: [],
    upcoming: [],
    isEmpty: true,
    generatorsById: new Map([[GENERATOR.id, GENERATOR]]),
    ...overrides
  })
  return render(<MaintenanceScreen />)
}

const DETAILS = '/generator/gen-1/template-details?templateId=tmpl-1'
const RECORD = '/generator/gen-1/record-maintenance?templateId=tmpl-1'

it('opens the task details from a row that is not due yet', async () => {
  await setup({ isEmpty: false, upcoming: [UPCOMING] })
  await fireEvent.press(screen.getByText('Oil change'))
  expect(mockPush).toHaveBeenLastCalledWith(DETAILS)
})

it('keeps the record shortcut separate from the row on due tasks', async () => {
  await setup({
    isEmpty: false,
    overdue: [{ ...UPCOMING, urgency: 'overdue' }]
  })
  // On iOS 26 the row's tap area would swallow the taps of a button inside it.
  const row = within(screen.getByTestId('maintenance-item'))
  expect(row.queryByText('Record')).toBeNull()

  await fireEvent.press(screen.getByText('Record'))
  expect(mockPush).toHaveBeenLastCalledWith(RECORD)
  await fireEvent.press(screen.getByText('Oil change'))
  expect(mockPush).toHaveBeenLastCalledWith(DETAILS)
})

describe('empty state', () => {
  const action = () => screen.queryByTestId('maintenance-empty-action')

  it('gives members no instruction they cannot follow', async () => {
    await setup({})
    expect(screen.getByText(/will appear here/)).toBeOnTheScreen()
    expect(action()).toBeNull()
  })

  it('sends an admin without generators to create one', async () => {
    await setup({
      admin: true,
      availableGenerators: [],
      generatorsById: new Map()
    })
    await fireEvent.press(screen.getByTestId('maintenance-empty-action'))
    expect(mockPush).toHaveBeenLastCalledWith('/generator/create')
  })

  it('lets an admin add a task when one generator is in scope', async () => {
    await setup({ admin: true })
    await fireEvent.press(screen.getByTestId('maintenance-empty-action'))
    expect(mockPush).toHaveBeenLastCalledWith(
      '/generator/gen-1/create-template'
    )
  })

  it('offers no action when several generators are in scope', async () => {
    await setup({
      admin: true,
      generatorsById: new Map([
        ['gen-1', GENERATOR],
        ['gen-2', { id: 'gen-2', title: 'Yamaha' }]
      ])
    })
    expect(action()).toBeNull()
  })
})

describe('without an organization', () => {
  it('offers to create or join one', async () => {
    await setup({ userOrgs: [] })
    expect(screen.getByTestId('no-organizations')).toBeOnTheScreen()
  })

  it('shows nothing until the organizations have loaded', async () => {
    await setup({ userOrgs: [], isOrgsLoading: true })
    expect(screen.queryByTestId('no-organizations')).toBeNull()
    expect(screen.queryByTestId('maintenance-empty')).toBeNull()
  })
})

it('lists a task that is due soon, with the record shortcut', async () => {
  await setup({
    isEmpty: false,
    dueSoon: [{ ...UPCOMING, urgency: 'due_soon' }]
  })
  expect(screen.getByText('Due Soon')).toBeOnTheScreen()
  expect(screen.getByText('Oil change')).toBeOnTheScreen()

  await fireEvent.press(screen.getByText('Record'))
  expect(mockPush).toHaveBeenLastCalledWith(RECORD)
})
