import { differenceInMilliseconds } from 'date-fns'

import { formatDuration } from '@/lib/utils/time'

import { useTickingNow } from './use-ticking-now'

interface RestCountdown {
  remainingFormatted: string
  progress: number
}

/**
 * Countdown for the generator rest period, updated every second while `active`.
 * `progress` is the fraction of rest completed (0 -> 1). See `useTickingNow`
 * for `sampleKey`.
 */
export function useRestCountdown(
  restEndsAt: Date,
  requiredRestHours: number,
  active: boolean,
  sampleKey: string
): RestCountdown {
  const now = useTickingNow(active, `${restEndsAt.toISOString()}:${sampleKey}`)

  const remainingMs = Math.max(0, differenceInMilliseconds(restEndsAt, now))
  const totalMs = requiredRestHours * 3_600_000

  return {
    remainingFormatted: formatDuration(remainingMs),
    progress: Math.min((totalMs - remainingMs) / totalMs, 1)
  }
}
