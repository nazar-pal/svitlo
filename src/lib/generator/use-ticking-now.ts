import { useEffect, useState } from 'react'

import { useResampledNow } from '@/lib/hooks/use-resampled-now'

/**
 * Current time, updated every second while `active`. An inactive clock holds
 * its last sample; it is re-sampled when `active` or `sampleKey` changes, in
 * the same render, so a timer never shows a frame of the old clock.
 */
export function useTickingNow(active: boolean, sampleKey: string): Date {
  const sampled = useResampledNow(`${active}:${sampleKey}`)
  const [tick, setTick] = useState({ sampled, now: sampled })

  useEffect(() => {
    if (!active) return
    const interval = setInterval(
      () => setTick({ sampled, now: new Date() }),
      1000
    )
    return () => clearInterval(interval)
  }, [active, sampled])

  // Matched by sample, not by time, because the phone's clock can move back.
  return tick.sampled === sampled ? tick.now : sampled
}
