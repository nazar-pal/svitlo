import { fireEvent, render, screen } from '@testing-library/react-native'

import { logManualSession } from '@/data/client/mutations'
import { fail, ok } from '@/data/shared/result'

import LogSessionScreen from '../screen'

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
jest.mock(
  '@expo/ui/swift-ui',
  () =>
    jest.requireActual('@/components/form/__tests__/mock-form')
      .mockSwiftUiModule
)
jest.mock('heroui-native', () => {
  const Null = () => null
  return {
    Card: Object.assign(Null, { Body: Null, Title: Null, Description: Null }),
    TextArea: Null
  }
})
jest.mock('@/lib/haptics', () => ({ notifySuccess: jest.fn() }))
jest.mock('@/lib/hooks/use-drizzle-query', () => ({
  useDrizzleQuery: () => ({ data: [] })
}))
jest.mock('@/data/client/mutations', () => ({ logManualSession: jest.fn() }))
jest.mock('@/data/client/queries', () => ({ getGenerator: jest.fn() }))
jest.mock('@/lib/hooks/use-authed-params', () => ({
  useAuthedParams: () => ({ userId: 'user-1', params: { id: 'gen-1' } })
}))

const logMock = jest.mocked(logManualSession)

beforeEach(() => jest.clearAllMocks())

it('explains that the end must be after the start', async () => {
  await render(<LogSessionScreen />)
  const [startPicker, endPicker] = screen.getAllByTestId('date-picker')
  await fireEvent(startPicker, 'dateChange', endPicker.props.selection)
  await fireEvent.press(screen.getByTestId('submit'))

  expect(screen.getByText('End time must be after start time')).toBeTruthy()
  expect(logMock).not.toHaveBeenCalled()
})

it('shows why the run was refused', async () => {
  logMock.mockResolvedValue(fail('END_TIME_IN_FUTURE'))
  await render(<LogSessionScreen />)
  await fireEvent.press(screen.getByTestId('submit'))

  expect(screen.getByText('End time cannot be in the future')).toBeTruthy()
  expect(mockBack).not.toHaveBeenCalled()
})

it('keeps the end range valid when the clock moves back mid-edit', async () => {
  jest.useFakeTimers({ now: new Date('2026-01-10T12:00:00Z') })
  const { rerender } = await render(<LogSessionScreen />)
  jest.setSystemTime(new Date('2026-01-10T09:00:00Z'))
  await rerender(<LogSessionScreen />)
  const [startPicker] = screen.getAllByTestId('date-picker')
  const start = new Date('2026-01-10T10:30:00Z')
  await fireEvent(startPicker, 'dateChange', start)

  const [, endPicker] = screen.getAllByTestId('date-picker')
  expect(endPicker.props.range).toEqual({ start, end: start })
  jest.useRealTimers()
})

it('saves the picked times and closes', async () => {
  logMock.mockResolvedValue(ok)
  await render(<LogSessionScreen />)
  const [startPicker, endPicker] = screen.getAllByTestId('date-picker')
  await fireEvent(startPicker, 'dateChange', new Date('2026-01-10T08:00:00Z'))
  await fireEvent(endPicker, 'dateChange', new Date('2026-01-10T09:30:00Z'))
  await fireEvent.press(screen.getByTestId('submit'))

  expect(logMock).toHaveBeenCalledWith('user-1', {
    generatorId: 'gen-1',
    startedAt: '2026-01-10T08:00:00.000Z',
    stoppedAt: '2026-01-10T09:30:00.000Z'
  })
  expect(mockBack).toHaveBeenCalledTimes(1)
})
