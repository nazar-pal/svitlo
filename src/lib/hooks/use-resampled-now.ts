import { useState } from 'react'

// Returns a `Date` that stays the same until `key` changes. The new sample is
// returned in the same render, so callers never show a frame of the old clock.
export function useResampledNow(key: string): Date {
  const [sample, setSample] = useState(() => ({ key, now: new Date() }))
  if (sample.key === key) return sample.now

  const next = { key, now: new Date() }
  setSample(next)
  return next.now
}
