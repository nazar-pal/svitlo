import { fireEvent, render, screen } from '@testing-library/react-native'

import { updateGenerator } from '@/data/client/mutations'
import { ok } from '@/data/shared/result'

import GeneratorSettingsScreen from '../screen'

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
jest.mock('@/lib/haptics', () => ({ notifySuccess: jest.fn() }))
jest.mock('@/lib/hooks/use-drizzle-query', () => ({
  useDrizzleQuery: () => ({ data: [] })
}))
jest.mock('heroui-native', () => ({ Button: () => null }))
jest.mock('@/components/assigned-members-section', () => ({
  AssignedMembersSection: () => null
}))
jest.mock('@/components/form-error', () => ({ FormError: () => null }))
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

it('saves run and rest hours typed with a decimal comma', async () => {
  await render(<GeneratorSettingsScreen />)
  await fireEvent.changeText(screen.getByTestId('Max Run Hours'), '7,5')
  await fireEvent.changeText(screen.getByTestId('Rest Hours'), '1,25')
  await fireEvent.press(screen.getByTestId('submit'))

  expect(updateMock).toHaveBeenCalledWith(
    'admin-1',
    'gen-1',
    expect.objectContaining({
      maxConsecutiveRunHours: 7.5,
      requiredRestHours: 1.25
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
