import { fireEvent, render, screen } from '@testing-library/react-native'

import {
  createMaintenanceTemplate,
  updateMaintenanceTemplate
} from '@/data/client/mutations'
import { ok } from '@/data/shared/result'

import CreateTemplateScreen from '../create-template/screen'
import EditTemplateScreen from '../edit-template/screen'

const mockBack = jest.fn()

jest.mock('expo-router', () => ({
  usePreventRemove: () => jest.fn(),
  useRouter: () => ({ back: mockBack })
}))
jest.mock(
  '@/components/form/form-screen',
  () =>
    jest.requireActual('@/components/form/__tests__/mock-form')
      .mockFormScreenModule
)
jest.mock(
  '@/components/form/form-field',
  () =>
    jest.requireActual('@/components/form/__tests__/mock-form')
      .mockFormFieldModule
)
jest.mock('heroui-native', () => {
  const Null = () => null
  const { View } = jest.requireActual('react-native')
  return {
    Tabs: Object.assign(
      (props: object) => <View testID="trigger" {...props} />,
      {
        List: Null,
        Indicator: Null,
        Trigger: Null,
        Label: Null
      }
    )
  }
})
jest.mock('@/lib/haptics', () => ({
  notifySuccess: jest.fn(),
  selection: jest.fn()
}))
jest.mock('@/data/client/mutations', () => ({
  createMaintenanceTemplate: jest.fn(),
  updateMaintenanceTemplate: jest.fn()
}))
jest.mock('@/data/client/queries', () => ({
  getMaintenanceTemplate: jest.fn()
}))
jest.mock('@/lib/hooks/use-authed-params', () => ({
  useAuthedParams: () => ({ userId: 'user-1', params: { id: 'gen-1' } })
}))
jest.mock('@/lib/hooks/use-authed-entity', () => ({
  useAuthedEntity: () => ({
    userId: 'user-1',
    entity: {
      id: 'template-1',
      taskName: 'Oil change',
      description: null,
      triggerType: 'hours',
      triggerHoursInterval: 100,
      triggerCalendarDays: null
    }
  })
}))

const createMock = jest.mocked(createMaintenanceTemplate)
const updateMock = jest.mocked(updateMaintenanceTemplate)

const HOURS = 'Hours Interval'

beforeEach(() => {
  jest.clearAllMocks()
  createMock.mockResolvedValue(ok)
  updateMock.mockResolvedValue(ok)
})

describe('create maintenance template', () => {
  it('saves an hours interval typed with a decimal comma', async () => {
    await render(<CreateTemplateScreen />)
    await fireEvent.changeText(screen.getByTestId('Task Name'), 'Oil change')
    await fireEvent.changeText(screen.getByTestId(HOURS), '12,5')
    await fireEvent.press(screen.getByTestId('submit'))

    expect(createMock).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({ triggerHoursInterval: 12.5 })
    )
    expect(mockBack).toHaveBeenCalledTimes(1)
  })

  it('refuses a malformed interval instead of truncating it', async () => {
    await render(<CreateTemplateScreen />)
    await fireEvent.changeText(screen.getByTestId('Task Name'), 'Oil change')
    await fireEvent.changeText(screen.getByTestId(HOURS), '1,2,3')
    await fireEvent.press(screen.getByTestId('submit'))

    expect(createMock).not.toHaveBeenCalled()
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('reports a blank interval as required', async () => {
    await render(<CreateTemplateScreen />)
    await fireEvent.changeText(screen.getByTestId('Task Name'), 'Oil change')
    await fireEvent.press(screen.getByTestId('submit'))

    expect(
      screen.getByText('Required for the selected trigger type')
    ).toBeOnTheScreen()
    expect(createMock).not.toHaveBeenCalled()
  })
})

describe('edit maintenance template', () => {
  it('closes without writing when nothing was changed', async () => {
    await render(<EditTemplateScreen />)
    await fireEvent.press(screen.getByTestId('submit'))

    expect(updateMock).not.toHaveBeenCalled()
    expect(mockBack).toHaveBeenCalledTimes(1)
  })

  it('saves an hours interval typed with a decimal comma', async () => {
    await render(<EditTemplateScreen />)
    await fireEvent.changeText(screen.getByTestId(HOURS), '0,5')
    await fireEvent.press(screen.getByTestId('submit'))

    expect(updateMock).toHaveBeenCalledWith(
      'user-1',
      'template-1',
      expect.objectContaining({ triggerHoursInterval: 0.5 })
    )
  })

  it.each([
    ['', 'Required for the selected trigger type'],
    ['1,2,3', 'Must be greater than 0']
  ])('refuses %p as an hours interval', async (text, message) => {
    await render(<EditTemplateScreen />)
    await fireEvent.changeText(screen.getByTestId(HOURS), text)
    await fireEvent.press(screen.getByTestId('submit'))

    expect(screen.getByText(message)).toBeOnTheScreen()
    expect(updateMock).not.toHaveBeenCalled()
    expect(mockBack).not.toHaveBeenCalled()
  })
})

it('saves the days of a calendar task when creating it', async () => {
  await render(<CreateTemplateScreen />)
  await fireEvent.changeText(screen.getByTestId('Task Name'), 'Oil change')
  await fireEvent(screen.getByTestId('trigger'), 'valueChange', 'calendar')
  await fireEvent.changeText(screen.getByTestId('Calendar Days'), '30')
  await fireEvent.press(screen.getByTestId('submit'))

  expect(createMock).toHaveBeenCalledWith(
    'user-1',
    expect.objectContaining({
      triggerType: 'calendar',
      triggerCalendarDays: 30
    })
  )
})

it('replaces the hours by days when the trigger becomes calendar', async () => {
  await render(<EditTemplateScreen />)
  await fireEvent(screen.getByTestId('trigger'), 'valueChange', 'calendar')
  await fireEvent.changeText(screen.getByTestId('Calendar Days'), '30')
  await fireEvent.changeText(screen.getByTestId('Description'), 'Use 10W-30')
  await fireEvent.press(screen.getByTestId('submit'))

  expect(updateMock).toHaveBeenCalledWith('user-1', 'template-1', {
    taskName: 'Oil change',
    description: 'Use 10W-30',
    triggerType: 'calendar',
    triggerHoursInterval: null,
    triggerCalendarDays: 30
  })
})
