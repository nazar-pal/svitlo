import { useEffect, useState } from 'react'

import {
  computeHomeReadiness,
  type HomeReadinessInput
} from './compute-home-readiness'

// The generators query's loading state is not passed in here, so an
// organization without generators looks the same as one whose query is still
// running. This timer gives the query time to finish; if generators arrive
// first, the effect re-runs and clears the timer.
const HOME_SETTLE_DELAY_MS = 150

export function useHomeReadiness(input: HomeReadinessInput): boolean {
  const readiness = computeHomeReadiness(input)
  const [ready, setReady] = useState(false)

  if (
    !ready &&
    (readiness.kind === 'ready-generators-loaded' ||
      readiness.kind === 'ready-no-orgs')
  )
    setReady(true)

  useEffect(() => {
    if (ready || readiness.kind !== 'waiting-for-generators-settle') return
    const timer = setTimeout(() => setReady(true), HOME_SETTLE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [readiness.kind, ready])

  return ready
}
