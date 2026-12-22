import { differenceInMilliseconds, parseISO } from 'date-fns'

import { formatDuration } from '@/lib/utils/time'

import { useTickingNow } from './use-ticking-now'

interface ElapsedTimer {
  elapsedTimeStr: string
  elapsedHours: number
}

/**
 * Elapsed time string and fractional hours since `startedAt`, updated every
 * second while `active`. See `useTickingNow` for `sampleKey`.
 */
export function useElapsedTimer(
  startedAt: string,
  active: boolean,
  sampleKey: string
): ElapsedTimer {
  const now = useTickingNow(active, `${startedAt}:${sampleKey}`)

  const elapsed = Math.max(
    0,
    differenceInMilliseconds(now, parseISO(startedAt))
  )
  return {
    elapsedTimeStr: formatDuration(elapsed),
    elapsedHours: elapsed / 3_600_000
  }
}
