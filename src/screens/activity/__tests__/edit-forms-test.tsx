import { fireEvent, render, screen } from '@testing-library/react-native'

import { updateMaintenanceRecord, updateSession } from '@/data/client/mutations'
import { ok } from '@/data/shared/result'
import { useAuthedEntity } from '@/lib/hooks/use-authed-entity'

import EditMaintenanceScreen from '../edit-maintenance/screen'
import EditSessionScreen from '../edit-session/screen'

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
    TextArea: jest.requireActual('react-native').TextInput
  }
})
jest.mock('@/lib/haptics', () => ({ notifySuccess: jest.fn() }))
jest.mock('@/lib/hooks/use-drizzle-query', () => ({
  useDrizzleQuery: () => ({ data: [] })
}))
jest.mock('@/data/client/mutations', () => ({
  updateMaintenanceRecord: jest.fn(),
  updateSession: jest.fn()
}))
jest.mock('@/data/client/queries', () => ({
  getGenerator: jest.fn(),
  getGeneratorSession: jest.fn(),
  getMaintenanceRecord: jest.fn(),
  getMaintenanceTemplate: jest.fn()
}))
jest.mock('@/lib/hooks/use-authed-entity', () => ({
  useAuthedEntity: jest.fn()
}))

const updateSessionMock = jest.mocked(updateSession)
const updateRecordMock = jest.mocked(updateMaintenanceRecord)

const session = {
  id: 'session-1',
  generatorId: 'gen-1',
  startedAt: '2026-01-10T10:00:00.000Z',
  stoppedAt: '2026-01-10T12:00:00.000Z'
}

function mockEntity<T extends { id: string }>(entity: T) {
  jest.mocked(useAuthedEntity).mockReturnValue({ userId: 'user-1', entity })
}

beforeEach(() => {
  jest.clearAllMocks()
  updateSessionMock.mockResolvedValue(ok)
  updateRecordMock.mockResolvedValue(ok)
})

describe('edit run', () => {
  it('closes without writing when nothing was changed', async () => {
    mockEntity(session)
    await render(<EditSessionScreen />)
    await fireEvent.press(screen.getByTestId('submit'))

    expect(updateSessionMock).not.toHaveBeenCalled()
    expect(mockBack).toHaveBeenCalledTimes(1)
  })

  it('explains that the end must be after the start', async () => {
    mockEntity(session)
    await render(<EditSessionScreen />)
    const [, endPicker] = screen.getAllByTestId('date-picker')
    await fireEvent(endPicker, 'dateChange', new Date(session.startedAt))
    await fireEvent.press(screen.getByTestId('submit'))

    expect(screen.getByText('End time must be after start time')).toBeTruthy()
    expect(updateSessionMock).not.toHaveBeenCalled()
  })

  it('saves the picked times and closes', async () => {
    mockEntity(session)
    await render(<EditSessionScreen />)
    const [startPicker, endPicker] = screen.getAllByTestId('date-picker')
    await fireEvent(startPicker, 'dateChange', new Date('2026-01-10T09:15:00Z'))
    await fireEvent(endPicker, 'dateChange', new Date('2026-01-10T11:45:00Z'))
    await fireEvent.press(screen.getByTestId('submit'))

    expect(updateSessionMock).toHaveBeenCalledWith('user-1', 'session-1', {
      startedAt: '2026-01-10T09:15:00.000Z',
      stoppedAt: '2026-01-10T11:45:00.000Z'
    })
    expect(mockBack).toHaveBeenCalledTimes(1)
  })

  it('keeps the end range valid when the run starts after this clock', async () => {
    const start = new Date(Date.now() + 5 * 60_000)
    const stop = new Date(start.getTime() + 60_000)
    mockEntity({
      ...session,
      startedAt: start.toISOString(),
      stoppedAt: stop.toISOString()
    })
    await render(<EditSessionScreen />)
    const [, endPicker] = screen.getAllByTestId('date-picker')

    expect(endPicker.props.range).toEqual({ start, end: start })
  })
})

describe('edit maintenance record', () => {
  it('saves the changed date and notes', async () => {
    mockEntity({
      id: 'record-1',
      generatorId: 'gen-1',
      templateId: 'template-1',
      performedAt: '2026-01-10T10:00:00.000Z',
      notes: 'Oil'
    })
    await render(<EditMaintenanceScreen />)
    await fireEvent(
      screen.getByTestId('date-picker'),
      'dateChange',
      new Date('2026-01-09T08:00:00Z')
    )
    await fireEvent.changeText(
      screen.getByDisplayValue('Oil'),
      'Oil and filter'
    )
    await fireEvent.press(screen.getByTestId('submit'))

    expect(updateRecordMock).toHaveBeenCalledWith('user-1', 'record-1', {
      performedAt: '2026-01-09T08:00:00.000Z',
      notes: 'Oil and filter'
    })
    expect(mockBack).toHaveBeenCalledTimes(1)
  })

  it('closes without writing when nothing was changed', async () => {
    mockEntity({
      id: 'record-1',
      generatorId: 'gen-1',
      templateId: 'template-1',
      performedAt: '2026-01-10T10:00:00.000Z',
      notes: null
    })
    await render(<EditMaintenanceScreen />)
    await fireEvent.press(screen.getByTestId('submit'))

    expect(updateRecordMock).not.toHaveBeenCalled()
    expect(mockBack).toHaveBeenCalledTimes(1)
  })
})
