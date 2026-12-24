import { useRef, useState } from 'react'

/**
 * Drops calls made while an earlier one is still running. The ref blocks a
 * second tap in the same frame, before `isPending` has re-rendered; the state
 * is for disabling UI.
 */
export function useSingleFlight() {
  const inFlightRef = useRef(false)
  const [isPending, setIsPending] = useState(false)

  async function run(task: () => Promise<unknown>): Promise<void> {
    if (inFlightRef.current) return
    inFlightRef.current = true
    setIsPending(true)
    try {
      await task()
    } finally {
      inFlightRef.current = false
      setIsPending(false)
    }
  }

  return { run, isPending }
}
