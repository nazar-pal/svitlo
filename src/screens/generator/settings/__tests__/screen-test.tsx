import { fireEvent, render, screen } from '@testing-library/react-native'

import { updateGenerator } from '@/data/client/mutations'
import { fail, ok } from '@/data/shared/result'
import { confirmDeleteGenerator } from '@/lib/alerts'

import GeneratorSettingsScreen from '../screen'

const mockBack = jest.fn()
const mockDismissAll = jest.fn()
const mockDisablePrevention = jest.fn()

jest.mock('expo-router', () => ({
  usePreventRemove: () => mockDisablePrevention,
  useRouter: () => ({ back: mockBack, dismissAll: mockDismissAll })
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
jest.mock('@/lib/haptics', () => ({ notifySuccess: jest.fn() }))
jest.mock('@/lib/hooks/use-drizzle-query', () => ({
  useDrizzleQuery: () => ({ data: [] })
}))
jest.mock('heroui-native', () => ({
  Button: jest.requireActual('react-native').Text
}))
jest.mock('@/lib/alerts', () => ({ confirmDeleteGenerator: jest.fn() }))
jest.mock('@/components/assigned-members-section', () => ({
  AssignedMembersSection: () => null
}))
jest.mock('@/components/form-error', () => ({
  FormError: ({ message }: { message: string }) => {
    const { Text } = jest.requireActual('react-native')
    return <Text>{message}</Text>
  }
}))
jest.mock('@/data/client/mutations', () => ({ updateGenerator: jest.fn() }))
jest.mock('@/data/client/queries', () => ({
  getAllUsers: jest.fn(),
  getGeneratorAssignments: jest.fn(),
  getOrgMembers: jest.fn()
}))
jest.mock('@/lib/hooks/use-authed-entity', () => ({
  useAuthedEntity: () => ({
    userId: 'admin-1',
    entity: {
      id: 'gen-1',
      organizationId: 'org-1',
      title: 'Main',
      model: 'Honda EU22i',
      description: null,
      maxConsecutiveRunHours: 8,
      requiredRestHours: 4,
      runWarningThresholdPct: 80
    }
  })
}))

const updateMock = jest.mocked(updateGenerator)

beforeEach(() => {
  jest.clearAllMocks()
  updateMock.mockResolvedValue(ok)
})

it('saves the description and hours typed with a decimal comma', async () => {
  await render(<GeneratorSettingsScreen />)
  await fireEvent.changeText(screen.getByTestId('Max Run Hours'), '7,5')
  await fireEvent.changeText(screen.getByTestId('Rest Hours'), '1,25')
  await fireEvent.changeText(screen.getByTestId('Description'), 'By the gate')
  await fireEvent.press(screen.getByTestId('submit'))

  expect(updateMock).toHaveBeenCalledWith(
    'admin-1',
    'gen-1',
    expect.objectContaining({
      maxConsecutiveRunHours: 7.5,
      requiredRestHours: 1.25,
      description: 'By the gate'
    })
  )
  expect(mockBack).toHaveBeenCalledTimes(1)
})

it.each(['', '1,2,3'])('refuses %p as run hours', async text => {
  await render(<GeneratorSettingsScreen />)
  await fireEvent.changeText(screen.getByTestId('Max Run Hours'), text)
  await fireEvent.press(screen.getByTestId('submit'))

  expect(updateMock).not.toHaveBeenCalled()
  expect(mockBack).not.toHaveBeenCalled()
})

it('reads the warning threshold the way it reads the hours', async () => {
  await render(<GeneratorSettingsScreen />)
  await fireEvent.changeText(screen.getByTestId('Warning Threshold %'), '1e1')
  await fireEvent.press(screen.getByTestId('submit'))

  expect(updateMock).not.toHaveBeenCalled()
  expect(mockBack).not.toHaveBeenCalled()
})

it('reports a blank warning threshold with the percent rule', async () => {
  await render(<GeneratorSettingsScreen />)
  await fireEvent.changeText(screen.getByTestId('Warning Threshold %'), '')
  await fireEvent.press(screen.getByTestId('submit'))

  expect(screen.getByText('Must be at least 1%')).toBeOnTheScreen()
  expect(updateMock).not.toHaveBeenCalled()
})

it('closes after a delete without asking about unsaved changes', async () => {
  jest
    .mocked(confirmDeleteGenerator)
    .mockImplementation((_userId, _generatorId, _title, onDeleted) =>
      onDeleted?.()
    )
  await render(<GeneratorSettingsScreen />)
  await fireEvent.changeText(screen.getByTestId('Max Run Hours'), '7')
  await fireEvent.press(screen.getByTestId('gen-settings-delete'))

  expect(mockDismissAll).toHaveBeenCalledTimes(1)
  expect(mockDisablePrevention).toHaveBeenCalledTimes(1)
  expect(mockDisablePrevention.mock.invocationCallOrder[0]).toBeLessThan(
    mockDismissAll.mock.invocationCallOrder[0]
  )
})

it('shows why a save was refused and stays open', async () => {
  updateMock.mockResolvedValue(fail('GENERATOR_NOT_FOUND'))
  await render(<GeneratorSettingsScreen />)
  await fireEvent.changeText(screen.getByTestId('Max Run Hours'), '7')
  await fireEvent.press(screen.getByTestId('submit'))

  expect(screen.getByText('Generator not found')).toBeOnTheScreen()
  expect(mockBack).not.toHaveBeenCalled()
})

it('closes without writing when nothing was changed', async () => {
  await render(<GeneratorSettingsScreen />)
  await fireEvent.press(screen.getByTestId('submit'))

  expect(updateMock).not.toHaveBeenCalled()
  expect(mockBack).toHaveBeenCalledTimes(1)
})
