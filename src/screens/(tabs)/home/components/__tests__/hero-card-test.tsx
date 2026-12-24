import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { Alert } from 'react-native'

import { startSession, stopSession } from '@/data/client/mutations'
import type { GeneratorSession } from '@/data/client/db-schema'

import { HeroCard, type HeroCardItem } from '../hero-card'

jest.mock('@/components/skia-progress-bar', () => ({
  SkiaProgressBar: () => null
}))
jest.mock('../idle-pulse', () => {
  const { View } = jest.requireActual('react-native')
  return { IdlePulse: () => <View testID="idle-pulse" /> }
})
jest.mock('@/components/native-tap-overlay', () => {
  const { Pressable } = jest.requireActual('react-native')
  return {
    NativeTapOverlay: (props: object) => <Pressable role="button" {...props} />
  }
})
jest.mock('heroui-native', () => ({
  useThemeColor: (colors: string | string[]) => colors
}))
jest.mock('@/lib/haptics', () => ({
  notifySuccess: jest.fn(),
  notifyWarning: jest.fn()
}))
jest.mock('@/data/client/mutations', () => ({
  startSession: jest.fn(),
  stopSession: jest.fn()
}))

const NOW = new Date('2026-01-15T12:00:00Z')

const openSession: GeneratorSession = {
  id: 'sess-1',
  generatorId: 'gen-1',
  startedByUserId: 'user-1',
  stoppedByUserId: null,
  startedAt: '2026-01-15T06:00:00Z',
  stoppedAt: null
}

const available: HeroCardItem = {
  generator: {
    id: 'gen-1',
    organizationId: 'org-1',
    title: 'Gen 1',
    model: 'Model A',
    description: null,
    maxConsecutiveRunHours: 8,
    requiredRestHours: 4,
    runWarningThresholdPct: 80,
    createdAt: '2026-01-01T00:00:00Z'
  },
  statusInfo: {
    status: 'available',
    openSession: null,
    restEndsAt: null,
    consecutiveRunHours: 0
  },
  nextMaintenance: null,
  canOperate: true,
  isMyActiveSession: false,
  lifetimeHours: 0,
  assignedUserNames: []
}

const running: HeroCardItem = {
  ...available,
  statusInfo: { ...available.statusInfo, status: 'running', openSession }
}

function card(item: HeroCardItem, isCurrent = true) {
  return (
    <HeroCard
      item={item}
      userId="user-1"
      isCurrent={isCurrent}
      isActive={isCurrent}
      clockSampleKey="0"
    />
  )
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.setSystemTime(NOW)
  jest.mocked(startSession).mockReset().mockResolvedValue({ ok: true })
  jest.mocked(stopSession).mockReset().mockResolvedValue({ ok: true })
})

afterEach(() => jest.useRealTimers())

it('ignores the second tap of a double tap on start, then allows stop', async () => {
  const { rerender } = await render(card(available))
  await fireEvent.press(screen.getByRole('button'))
  expect(startSession).toHaveBeenCalledTimes(1)

  // The insert is local, so the card flips before the second tap lands.
  await rerender(card(running))
  await fireEvent.press(screen.getByRole('button'))
  expect(stopSession).not.toHaveBeenCalled()

  await act(() => jest.advanceTimersByTimeAsync(1000))
  await fireEvent.press(screen.getByRole('button'))
  expect(stopSession).toHaveBeenCalledWith('user-1', 'sess-1')
})

it('does not restart a run on a double-tapped stop', async () => {
  const { rerender } = await render(card(running))
  await fireEvent.press(screen.getByRole('button'))
  await rerender(card(available))
  await fireEvent.press(screen.getByRole('button'))
  expect(stopSession).toHaveBeenCalledTimes(1)
  expect(startSession).not.toHaveBeenCalled()
})

it('does not offer to override the rest on a double-tapped stop', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  alert.mockClear()
  const { rerender } = await render(card(running))
  await fireEvent.press(screen.getByRole('button'))

  // Stopping at the run limit puts the generator straight into resting.
  await rerender(
    card({
      ...available,
      statusInfo: {
        status: 'resting',
        openSession: null,
        restEndsAt: new Date('2026-01-15T16:00:00Z'),
        consecutiveRunHours: 8
      }
    })
  )
  await fireEvent.press(screen.getByRole('button'))
  expect(alert).not.toHaveBeenCalled()

  await act(() => jest.advanceTimersByTimeAsync(1000))
  await fireEvent.press(screen.getByRole('button'))
  expect(alert).toHaveBeenCalledTimes(1)
})

it('allows an immediate retry after a failed start', async () => {
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  jest
    .mocked(startSession)
    .mockResolvedValue({ ok: false, error: { code: 'GENERATOR_NOT_FOUND' } })
  await render(card(available))
  await fireEvent.press(screen.getByRole('button'))
  await fireEvent.press(screen.getByRole('button'))
  expect(startSession).toHaveBeenCalledTimes(2)
})

it('disables the control without access to the generator', async () => {
  await render(card({ ...available, canOperate: false }))
  expect(screen.getByRole('button')).toBeDisabled()
})

it('shows the real elapsed time on a neighbouring card, without the pulse', async () => {
  await render(card(running, false))
  expect(screen.getByText('6:00:00')).toBeOnTheScreen()
  expect(screen.queryByTestId('idle-pulse')).toBeNull()
  expect(screen.queryByTestId('home-start-stop-button')).toBeNull()
})

it('exposes stable test ids on the current card', async () => {
  await render(card(running))
  expect(screen.getByTestId('home-start-stop-button')).toBeOnTheScreen()
  expect(screen.getByTestId('home-status-label')).toHaveTextContent('Running')
})

it('counts earlier runs without enough rest towards the run limit', async () => {
  // 6 h of this run plus 2 h before it reach the 8 h limit exactly.
  await render(
    card({
      ...running,
      statusInfo: { ...running.statusInfo, consecutiveRunHours: 2 }
    })
  )
  expect(screen.getByText('8h elapsed')).toBeOnTheScreen()
  expect(screen.getByText('6:00:00').props.className).toContain('text-danger')
})
