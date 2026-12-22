import { differenceInMilliseconds, parseISO } from 'date-fns'

import { formatDuration } from '@/lib/utils/time'

import { useTickingNow } from './use-ticking-now'

interface ElapsedTimer {
  elapsedTimeStr: string
  elapsedHours: number
}

/**
 * Returns a live-updating elapsed time string and fractional hours from a start
 * timestamp. Updates every second while startedAt is non-null.
 */
export function useElapsedTimer(startedAt: string | null): ElapsedTimer {
  const now = useTickingNow(startedAt)

  if (!startedAt) return { elapsedTimeStr: '0:00:00', elapsedHours: 0 }

  const elapsed = Math.max(
    0,
    differenceInMilliseconds(now, parseISO(startedAt))
  )
  return {
    elapsedTimeStr: formatDuration(elapsed),
    elapsedHours: elapsed / 3_600_000
  }
}
