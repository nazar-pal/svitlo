import { z } from 'zod'

import { storage } from '@/lib/storage'

const rejectionSchema = z.object({
  table: z.string(),
  op: z.enum(['insert', 'update', 'delete']),
  id: z.string(),
  reason: z.string(),
  /** Name of the affected item, when it could be resolved. */
  item: z.string().optional(),
  /** When the refused run or maintenance took place. */
  occurredAt: z.number().optional(),
  endedAt: z.number().optional(),
  /** When the server refused the change. */
  timestamp: z.number()
})

export type SyncRejectionEntry = z.infer<typeof rejectionSchema>

export interface SyncOutbox {
  recordRejection(entry: Omit<SyncRejectionEntry, 'timestamp'>): void
  clear(): void
  getRejections(): readonly SyncRejectionEntry[]
  subscribe(listener: () => void): () => void
}

const STORAGE_KEY = 'sync-rejections'
const MAX_ENTRIES = 50

function readStored(): readonly SyncRejectionEntry[] {
  const stored = storage.getString(STORAGE_KEY)
  if (!stored) return []
  const parsed = z.array(rejectionSchema).safeParse(JSON.parse(stored))
  return parsed.success ? parsed.data : []
}

/**
 * Changes the server refused for good. They are kept across restarts, because
 * by then the change itself is gone from the local database and this list is
 * the only trace of it. `SyncOutboxProvider` clears it on sign-out.
 */
export function createSyncOutbox(opts?: { now?: () => number }): SyncOutbox {
  const now = opts?.now ?? Date.now
  let rejections = readStored()
  const listeners = new Set<() => void>()

  function update(next: readonly SyncRejectionEntry[]) {
    rejections = next
    if (next.length > 0) storage.set(STORAGE_KEY, JSON.stringify(next))
    else storage.remove(STORAGE_KEY)
    for (const listener of listeners) listener()
  }

  return {
    recordRejection(entry) {
      // Later changes to a row that was never added fail with it, and the user
      // already sees that the whole row is missing.
      const isRowMissing = rejections.some(
        r => r.table === entry.table && r.op === 'insert' && r.id === entry.id
      )
      if (isRowMissing && entry.op !== 'insert') return

      // A replayed upload reports the same write again.
      const others = rejections.filter(
        r => r.table !== entry.table || r.op !== entry.op || r.id !== entry.id
      )
      update([...others, { ...entry, timestamp: now() }].slice(-MAX_ENTRIES))
    },
    clear() {
      update([])
    },
    getRejections() {
      return rejections
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    }
  }
}
