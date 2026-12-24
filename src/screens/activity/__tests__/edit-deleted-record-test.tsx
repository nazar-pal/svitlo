import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { useSyncExternalStore } from 'react'

import { updateMaintenanceRecord } from '@/data/client/mutations'
import { fail } from '@/data/shared/result'
import { useDrizzleQuery } from '@/lib/hooks/use-drizzle-query'

import EditMaintenanceScreen from '../edit-maintenance/screen'

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ recordId: 'record-1' }),
  usePreventRemove: () => jest.fn(),
  useRouter: () => ({ back: jest.fn() })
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
    TextArea:
      jest.requireActual<typeof import('react-native')>('react-native')
        .TextInput
  }
})
jest.mock('@/lib/haptics', () => ({ notifySuccess: jest.fn() }))
jest.mock('@/lib/hooks/use-drizzle-query', () => ({
  useDrizzleQuery: jest.fn()
}))
jest.mock('@/lib/powersync', () => ({
  useLocalUser: () => ({ id: 'user-1' })
}))
jest.mock('@/data/client/mutations', () => ({
  updateMaintenanceRecord: jest.fn()
}))
jest.mock('@/data/client/queries', () => ({
  getGenerator: () => 'generator',
  getMaintenanceRecord: () => 'record',
  getMaintenanceTemplate: () => 'template'
}))

const NO_ROWS: object[] = []
const listeners = new Set<() => void>()
let recordRows = NO_ROWS

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

async function syncRecordRows(rows: object[]) {
  await act(async () => {
    recordRows = rows
    listeners.forEach(notify => notify())
  })
}

it('keeps the typed notes and explains a save after a sync deleted the record', async () => {
  jest.mocked(useDrizzleQuery).mockImplementation((query: unknown) => {
    const rows = useSyncExternalStore(subscribe, () => recordRows)
    return {
      data: query === 'record' ? rows : NO_ROWS,
      isLoading: false,
      isFetching: false,
      error: undefined
    }
  })
  jest
    .mocked(updateMaintenanceRecord)
    .mockResolvedValue(fail('RECORD_NOT_FOUND'))

  const record = {
    id: 'record-1',
    generatorId: 'gen-1',
    templateId: 'template-1',
    performedAt: '2026-01-10T10:00:00.000Z',
    notes: 'Oil'
  }

  await render(<EditMaintenanceScreen />)
  await syncRecordRows([record])
  // An untouched form follows a change that a sync brings in.
  await syncRecordRows([{ ...record, notes: 'Oil, 5W-30' }])
  await fireEvent.changeText(
    screen.getByDisplayValue('Oil, 5W-30'),
    'Oil and filter'
  )
  await syncRecordRows(NO_ROWS)

  expect(screen.getByDisplayValue('Oil and filter')).toBeOnTheScreen()
  await fireEvent.press(screen.getByTestId('submit'))
  expect(screen.getByText('Record not found')).toBeOnTheScreen()
})
