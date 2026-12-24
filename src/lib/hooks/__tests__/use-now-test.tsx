import { act, renderHook } from '@testing-library/react-native'
import { AppState } from 'react-native'

import { MINUTE_MS, useNow } from '../use-now'

beforeEach(() => {
  jest.useFakeTimers()
  jest.setSystemTime(new Date('2026-01-15T12:00:00Z'))
})

afterEach(() => jest.useRealTimers())

it('refreshes every minute', async () => {
  const { result } = await renderHook(() => useNow())
  await act(() => jest.advanceTimersByTime(MINUTE_MS))
  expect(result.current.now).toEqual(new Date('2026-01-15T12:01:00Z'))
})

it('refreshes when the app returns to the foreground', async () => {
  const { result } = await renderHook(() => useNow())
  const [, onChange] = jest.mocked(AppState.addEventListener).mock.lastCall!

  // iOS suspends timers in the background, so only the clock moves.
  jest.setSystemTime(new Date('2026-01-18T08:00:00Z'))
  await act(() => onChange('background'))
  expect(result.current.now).toEqual(new Date('2026-01-15T12:00:00Z'))

  await act(() => onChange('active'))
  expect(result.current.now).toEqual(new Date('2026-01-18T08:00:00Z'))
})

it('refreshes on request, before the next minute', async () => {
  const { result } = await renderHook(() => useNow())
  jest.setSystemTime(new Date('2026-01-15T12:00:10Z'))
  await act(() => result.current.resample())
  expect(result.current.now).toEqual(new Date('2026-01-15T12:00:10Z'))
})
