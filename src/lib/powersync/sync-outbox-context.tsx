import React, {
  createContext,
  useContext,
  useEffect,
  useSyncExternalStore
} from 'react'

import { useAuthSession } from '@/lib/auth/session'

import type { SyncOutbox, SyncRejectionEntry } from './sync-outbox'

const SyncOutboxContext = createContext<SyncOutbox | null>(null)

export function SyncOutboxProvider({
  outbox,
  children
}: {
  outbox: SyncOutbox
  children: React.ReactNode
}) {
  // Rejections belong to the signed-in account, so the next one must not see
  // them. An expired session keeps the identity and therefore the list.
  const isSignedOut = useAuthSession().phase === 'anonymous'
  useEffect(() => {
    if (isSignedOut) outbox.clear()
  }, [isSignedOut, outbox])

  return (
    <SyncOutboxContext.Provider value={outbox}>
      {children}
    </SyncOutboxContext.Provider>
  )
}

export function useSyncOutbox(): SyncOutbox {
  const ctx = useContext(SyncOutboxContext)
  if (!ctx)
    throw new Error('useSyncOutbox must be used inside SyncOutboxProvider')
  return ctx
}

export function useSyncRejections(): readonly SyncRejectionEntry[] {
  const outbox = useSyncOutbox()
  return useSyncExternalStore(
    outbox.subscribe,
    outbox.getRejections,
    outbox.getRejections
  )
}
