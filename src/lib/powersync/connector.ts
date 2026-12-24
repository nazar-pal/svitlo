import {
  UpdateType,
  type CommonPowerSyncDatabase,
  type CrudEntry,
  type PowerSyncBackendConnector,
  type PowerSyncCredentials
} from '@powersync/react-native'
import { ORPCError } from '@orpc/client'

import { rpcClient } from '@/data/client/rpc-client'

import {
  describeRejectedItem,
  rejectedItemTimes
} from './describe-rejected-item'
import type { SyncOutbox, SyncRejectionEntry } from './sync-outbox'
import { withQueuedSessionEdits, withoutCascadedDeletes } from './upload-ops'

// ── Public types ────────────────────────────────────────────────────────────

export interface CrudWrite {
  table: string
  op: 'insert' | 'update' | 'delete'
  id: string
  data: Record<string, unknown> | undefined
}

export type ApplyWriteResult =
  | { ok: true }
  | { ok: false; rejection: { table: string; message: string } }
  | { ok: false; error: string }

/**
 * Port for the remote sync backend. Production wires this to the oRPC
 * client; tests pass an in-memory fake. This is the only externalised
 * dependency of the connector.
 */
export interface SyncTransport {
  fetchToken(signal: AbortSignal): Promise<PowerSyncCredentials>
  applyWrite(write: CrudWrite, signal: AbortSignal): Promise<ApplyWriteResult>
}

// ── Requests of the current connection ──────────────────────────────────────

// Expo's fetch has no time limit of its own, and PowerSync uploads nothing else
// while it waits for an answer.
const REQUEST_TIMEOUT_MS = 30_000

let currentRequests = new AbortController()

/**
 * Cancels the requests of every connector built so far. Call it right before
 * disconnecting: PowerSync waits for a running token request or upload and
 * cannot cancel either, so a stalled one would hold up sign-out and the next
 * connection until it times out. Interrupted writes stay queued.
 */
export function abortSyncRequests() {
  currentRequests.abort()
  currentRequests = new AbortController()
}

// ── Factory ─────────────────────────────────────────────────────────────────

/**
 * Build a PowerSync backend connector, ready to hand to `powersync.connect()`.
 *
 * `uploadData` has two outcomes per write. An `ok: false` response is a
 * permanent verdict from our own API: it is recorded in the outbox and the
 * queue moves on. Anything thrown (network, timeout, 5xx, a 403 from a firewall
 * or proxy) keeps the whole transaction queued, and the SDK retries it. Writes
 * are never dropped because of an error the server did not mean as a verdict.
 */
export function createPowerSyncConnector(opts: {
  outbox: SyncOutbox
  onAuthExpired?: () => void
  transport?: SyncTransport
}): PowerSyncBackendConnector {
  const transport = opts.transport ?? defaultTransport()
  const { outbox, onAuthExpired } = opts
  const { signal: disconnectSignal } = currentRequests
  const createRequestSignal = () =>
    AbortSignal.any([disconnectSignal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)])

  // Not cached here: the SDK requires a fresh token on every call and keeps the
  // one it connected with. Shortly before that one expires it asks twice: the
  // first answer only makes it reconnect, and the reconnect asks again.
  async function fetchCredentials(): Promise<PowerSyncCredentials> {
    try {
      return await transport.fetchToken(createRequestSignal())
    } catch (error) {
      if (isAuthExpired(error)) onAuthExpired?.()
      throw error
    }
  }

  async function uploadData(database: CommonPowerSyncDatabase): Promise<void> {
    const transaction = await database.getNextCrudTransaction()
    if (!transaction) return

    const rejections: Omit<SyncRejectionEntry, 'timestamp'>[] = []
    let lastOp: { table: string; op: CrudWrite['op']; id: string } | null = null

    try {
      for (const op of withoutCascadedDeletes(transaction.crud)) {
        const write: CrudWrite = {
          table: op.table,
          op: writeOp(op),
          id: op.id,
          data: await withQueuedSessionEdits(database, op)
        }
        lastOp = { table: write.table, op: write.op, id: write.id }

        // Queued by versions that did not ignore empty updates yet.
        if (write.op === 'update' && Object.keys(write.data ?? {}).length === 0)
          continue

        const result = await transport.applyWrite(write, createRequestSignal())
        if (result.ok) continue

        rejections.push({
          ...lastOp,
          reason: rejectionReason(result),
          item: await describeRejectedItem(database, op),
          ...rejectedItemTimes(op, write.data)
        })
      }
    } catch (error) {
      console.error('[sync] upload failed', { lastOp, error })
      if (isAuthExpired(error)) onAuthExpired?.()
      throw error
    }

    // Recorded only once every op has a verdict, because a failure halfway
    // through replays the transaction from its first op.
    for (const rejection of rejections) outbox.recordRejection(rejection)
    await transaction.complete()
  }

  return { fetchCredentials, uploadData }
}

// ── Internal ────────────────────────────────────────────────────────────────

function isAuthExpired(error: unknown): boolean {
  return error instanceof ORPCError && error.code === 'UNAUTHORIZED'
}

function rejectionReason(result: Exclude<ApplyWriteResult, { ok: true }>) {
  if ('rejection' in result && result.rejection) return result.rejection.message
  if ('error' in result && typeof result.error === 'string') return result.error
  return 'Server returned ok:false without structured rejection or error'
}

function writeOp(op: CrudEntry): CrudWrite['op'] {
  if (op.op === UpdateType.DELETE) return 'delete'
  if (op.op === UpdateType.PATCH) return 'update'
  return 'insert'
}

function defaultTransport(): SyncTransport {
  return {
    async fetchToken(signal) {
      const result = await rpcClient.powersync.token(undefined, { signal })
      return {
        endpoint: result.endpoint,
        token: result.token,
        expiresAt: new Date(result.expiresAt)
      }
    },
    async applyWrite(write, signal) {
      return rpcClient.powersync.applyWrite(
        {
          table: write.table,
          op: write.op,
          id: write.id,
          data: write.data
        },
        { signal }
      )
    }
  }
}
