import { useEffect, useState } from 'react'

import { useResampledNow } from '@/lib/hooks/use-resampled-now'

/**
 * Current time, updated every second while `key` is non-null. A new key takes
 * effect in the same render, so a timer never shows a frame of the old clock.
 */
export function useTickingNow(key: string | null): Date {
  const sampledAtKeyChange = useResampledNow(key ?? '')
  const [tick, setTick] = useState(sampledAtKeyChange)

  useEffect(() => {
    if (key === null) return
    const interval = setInterval(() => setTick(new Date()), 1000)
    return () => clearInterval(interval)
  }, [key])

  return tick > sampledAtKeyChange ? tick : sampledAtKeyChange
}
