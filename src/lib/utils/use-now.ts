import { useEffect, useState } from 'react'
import { AppState } from 'react-native'

export const MINUTE_MS = 60_000

/**
 * Clock for anything derived from "how long ago": refreshes every minute and
 * when the app returns to the foreground. Pass `now` on explicitly, because the
 * React Compiler caches a function that reads the clock itself. `resample`
 * refreshes it early, for a change due at a known moment.
 */
export function useNow(): { now: Date; resample: () => void } {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), MINUTE_MS)
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') setNow(new Date())
    })
    return () => {
      clearInterval(interval)
      subscription.remove()
    }
  }, [])

  return { now, resample: () => setNow(new Date()) }
}
