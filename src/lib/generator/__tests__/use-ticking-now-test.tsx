import { act, renderHook } from '@testing-library/react-native'

import { useElapsedTimer } from '../use-elapsed-time'
import { useRestCountdown } from '../use-rest-countdown'

const STARTED_AT = '2026-01-15T06:00:00Z'

beforeEach(() => {
  jest.useFakeTimers()
  jest.setSystemTime(new Date('2026-01-15T12:00:00Z'))
})

afterEach(() => jest.useRealTimers())

interface Props {
  active: boolean
  sampleKey: string
}

function renderElapsed(initialProps: Props) {
  return renderHook(
    ({ active, sampleKey }: Props) =>
      useElapsedTimer(STARTED_AT, active, sampleKey),
    { initialProps }
  )
}

it('ticks every second while active', async () => {
  const { result } = await renderElapsed({ active: true, sampleKey: '0' })
  await act(() => jest.advanceTimersByTime(5000))
  expect(result.current.elapsedTimeStr).toBe('6:00:05')
})

it('follows the clock when it is set back while active', async () => {
  const { result } = await renderElapsed({ active: true, sampleKey: '0' })
  await act(() => jest.advanceTimersByTime(5000))

  jest.setSystemTime(new Date('2026-01-15T11:40:00Z'))
  await act(() => jest.advanceTimersByTime(1000))
  expect(result.current.elapsedTimeStr).toBe('5:40:01')
})

it('shows the real elapsed time while inactive, without ticking', async () => {
  const { result } = await renderElapsed({ active: false, sampleKey: '0' })
  expect(result.current.elapsedTimeStr).toBe('6:00:00')
  await act(() => jest.advanceTimersByTime(5000))
  expect(result.current.elapsedTimeStr).toBe('6:00:00')
})

it('catches up when a new sample is requested or it becomes active', async () => {
  const { result, rerender } = await renderElapsed({
    active: false,
    sampleKey: '0'
  })

  jest.setSystemTime(new Date('2026-01-15T13:00:00Z'))
  await rerender({ active: false, sampleKey: '1' })
  expect(result.current.elapsedTimeStr).toBe('7:00:00')

  jest.setSystemTime(new Date('2026-01-15T14:00:00Z'))
  await rerender({ active: true, sampleKey: '1' })
  expect(result.current.elapsedTimeStr).toBe('8:00:00')
})

it('counts an inactive rest down to its real remaining time', async () => {
  const { result } = await renderHook(() =>
    useRestCountdown(new Date('2026-01-15T13:00:00Z'), 4, false, '0')
  )
  expect(result.current.remainingFormatted).toBe('1:00:00')
  expect(result.current.progress).toBe(0.75)
})
