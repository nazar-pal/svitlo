import { addHours, parseISO } from 'date-fns'

import type { ParseKeys } from 'i18next'

import type { Generator, GeneratorSession } from '@/data/client/db-schema'

import {
  consecutiveRunHoursBefore,
  mergeRunIntervals,
  totalRunHours
} from './run-intervals'

export type GeneratorStatus = 'running' | 'resting' | 'available'

export const GENERATOR_STATUS_META = {
  running: { color: 'success' },
  resting: { color: 'warning' },
  available: { color: 'accent' }
} as const satisfies Record<GeneratorStatus, { color: string }>

export const GENERATOR_STATUS_KEYS = {
  running: 'generatorStatus.running',
  resting: 'generatorStatus.resting',
  available: 'generatorStatus.available'
} as const satisfies Record<GeneratorStatus, ParseKeys>

export interface GeneratorStatusInfo {
  status: GeneratorStatus
  openSession: GeneratorSession | null
  restEndsAt: Date | null
  consecutiveRunHours: number
}

/** Compute the state of a generator at `now` from its config and run history. */
export function computeGeneratorStatus(
  generator: Pick<Generator, 'maxConsecutiveRunHours' | 'requiredRestHours'>,
  sessions: readonly GeneratorSession[],
  now: Date
): GeneratorStatusInfo {
  const { maxConsecutiveRunHours, requiredRestHours } = generator

  const openSession = findOpenSession(sessions)
  const finishedRuns = mergeRunIntervals(
    sessions.filter(s => s.stoppedAt),
    now
  )

  if (openSession) {
    const openedAt = parseISO(openSession.startedAt).getTime()
    // A finished run may overlap the open one; its share after `openedAt` is
    // already in the open session's elapsed time.
    const runsBeforeOpen = finishedRuns
      .filter(run => run.start < openedAt)
      .map(run => ({ ...run, end: Math.min(run.end, openedAt) }))

    return {
      status: 'running',
      openSession,
      restEndsAt: null,
      consecutiveRunHours: consecutiveRunHoursBefore(
        runsBeforeOpen,
        openedAt,
        requiredRestHours
      )
    }
  }

  const lastRun = finishedRuns.at(-1)
  const consecutiveRunHours = lastRun
    ? consecutiveRunHoursBefore(finishedRuns, lastRun.end, requiredRestHours)
    : 0
  const restEndsAt =
    lastRun && consecutiveRunHours >= maxConsecutiveRunHours
      ? addHours(lastRun.end, requiredRestHours)
      : null
  const isResting = restEndsAt !== null && restEndsAt > now

  return {
    status: isResting ? 'resting' : 'available',
    openSession: null,
    restEndsAt: isResting ? restEndsAt : null,
    consecutiveRunHours
  }
}

/**
 * Two devices that were offline can each open a session on one generator. The
 * earliest one tells how long it has really been running.
 */
function findOpenSession(
  sessions: readonly GeneratorSession[]
): GeneratorSession | null {
  return sessions
    .filter(s => !s.stoppedAt)
    .reduce<GeneratorSession | null>(
      (earliest, s) =>
        earliest && parseISO(earliest.startedAt) <= parseISO(s.startedAt)
          ? earliest
          : s,
      null
    )
}

/** Total hours the generator has ever run, including an open session. */
export function computeLifetimeHours(
  sessions: readonly GeneratorSession[],
  now: Date
): number {
  return totalRunHours(mergeRunIntervals(sessions, now))
}
