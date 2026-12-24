import { parseISO } from 'date-fns'

import type { GeneratorSession } from '@/data/client/db-schema'

const HOUR_MS = 3_600_000

/** A stretch of continuous running, in epoch milliseconds. */
export interface RunInterval {
  start: number
  end: number
}

/**
 * Sessions as non-overlapping intervals, oldest first. The same run can be
 * recorded twice (two members logging it, or a log over a tracked run), so hour
 * totals must come from here and never from summing rows. Open sessions run
 * until `now`.
 */
export function mergeRunIntervals(
  sessions: readonly Pick<GeneratorSession, 'startedAt' | 'stoppedAt'>[],
  now: Date
): RunInterval[] {
  const intervals = sessions
    .map(({ startedAt, stoppedAt }) => {
      const start = parseISO(startedAt).getTime()
      const end = stoppedAt
        ? parseISO(stoppedAt).getTime()
        : Math.max(start, now.getTime())
      return { start, end }
    })
    .filter(({ start, end }) => start <= end)
    .sort((a, b) => a.start - b.start)

  const merged: RunInterval[] = []
  for (const interval of intervals) {
    const last = merged.at(-1)
    if (last && interval.start <= last.end)
      last.end = Math.max(last.end, interval.end)
    else merged.push(interval)
  }
  return merged
}

/** Total hours, counting only what ran after `since` when it is given. */
export function totalRunHours(
  intervals: readonly RunInterval[],
  since = -Infinity
): number {
  let totalMs = 0
  for (const { start, end } of intervals)
    totalMs += Math.max(0, end - Math.max(start, since))
  return totalMs / HOUR_MS
}

/**
 * Hours in the run block that leads up to `until`: walks back until a pause of
 * at least `requiredRestHours`.
 */
export function consecutiveRunHoursBefore(
  intervals: readonly RunInterval[],
  until: number,
  requiredRestHours: number
): number {
  let totalMs = 0
  let edge = until
  for (let i = intervals.length - 1; i >= 0; i--) {
    const { start, end } = intervals[i]
    if (edge - end >= requiredRestHours * HOUR_MS) break
    totalMs += end - start
    edge = start
  }
  return totalMs / HOUR_MS
}
