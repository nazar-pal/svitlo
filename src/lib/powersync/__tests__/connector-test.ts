/**
 * Boundary tests for the PowerSync connector.
 *
 * Every test drives `createPowerSyncConnector` through its public
 * interface (`fetchCredentials`, `uploadData`) and asserts on observable
 * outcomes: calls into the transport fake, entries recorded by the
 * injected outbox, `tx.complete()` calls, and thrown errors. Nothing
 * here reaches into private module state or tests internal helpers
 * directly.
 *
 * `@powersync/react-native` loads native modules, and
 * `@/data/client/rpc-client` builds the real client, so both are mocked.
 */

jest.mock('@powersync/react-native', () => ({
  UpdateType: { PUT: 'PUT', PATCH: 'PATCH', DELETE: 'DELETE' }
}))

jest.mock('@/data/client/rpc-client', () => ({
  rpcClient: { powersync: { token: jest.fn(), applyWrite: jest.fn() } }
}))

import { ORPCError } from '@orpc/client'
import Database from 'better-sqlite3'
import {
  UpdateType,
  type CommonPowerSyncDatabase,
  type CrudEntry,
  type PowerSyncCredentials
} from '@powersync/react-native'

import { rpcClient } from '@/data/client/rpc-client'

import {
  abortSyncRequests,
  createPowerSyncConnector,
  type ApplyWriteResult,
  type CrudWrite,
  type SyncTransport
} from '../connector'
import { createSyncOutbox, type SyncOutbox } from '../sync-outbox'

// ── Fakes ───────────────────────────────────────────────────────────────────

function defaultCredentials(): PowerSyncCredentials {
  return {
    endpoint: 'https://ps.test.local',
    token: 'tok_test',
    expiresAt: new Date(Date.now() + 600_000)
  }
}

function fakeTransport(
  opts: {
    token?: () => Promise<PowerSyncCredentials>
    applyWrite?: (write: CrudWrite) => Promise<ApplyWriteResult>
  } = {}
): SyncTransport & { calls: { token: number; writes: CrudWrite[] } } {
  const calls = { token: 0, writes: [] as CrudWrite[] }
  return {
    calls,
    async fetchToken() {
      calls.token++
      return opts.token ? opts.token() : defaultCredentials()
    },
    async applyWrite(write) {
      calls.writes.push(write)
      return opts.applyWrite ? opts.applyWrite(write) : { ok: true }
    }
  }
}

interface FakeCrudOp {
  op: CrudEntry['op']
  table: string
  id: string
  opData?: Record<string, unknown>
  previousValues?: Record<string, unknown>
}

function fakeCrudTransaction(ops: FakeCrudOp[]) {
  return {
    crud: ops as unknown as CrudEntry[],
    complete: jest.fn().mockResolvedValue(undefined)
  }
}

function fakeDatabase(
  tx: ReturnType<typeof fakeCrudTransaction> | null
): CommonPowerSyncDatabase {
  return {
    getNextCrudTransaction: jest.fn().mockResolvedValue(tx)
  } as unknown as CommonPowerSyncDatabase
}

// A queue backed by SQLite with the `ps_crud` layout PowerSync writes, so the
// connector's own SQL runs for real. `tables` seeds rows for name lookups.
function sqliteQueueDatabase(
  transactions: FakeCrudOp[][],
  tables: Record<string, Record<string, string>[]> = {}
) {
  const sqlite = new Database(':memory:')
  sqlite.exec('CREATE TABLE ps_crud (id INTEGER PRIMARY KEY, data TEXT)')
  for (const [table, rows] of Object.entries(tables))
    for (const row of rows) {
      const columns = Object.keys(row)
      sqlite.exec(
        `CREATE TABLE IF NOT EXISTS "${table}" (${columns.join(', ')})`
      )
      sqlite
        .prepare(
          `INSERT INTO "${table}" VALUES (${columns.map(() => '?').join(', ')})`
        )
        .run(...Object.values(row))
    }

  const queue = transactions.map(ops =>
    ops.map(op => {
      const { lastInsertRowid } = sqlite
        .prepare('INSERT INTO ps_crud (data) VALUES (?)')
        .run(
          JSON.stringify({
            op: op.op,
            id: op.id,
            type: op.table,
            data: op.opData,
            old: op.previousValues
          })
        )
      return { ...op, clientId: Number(lastInsertRowid) }
    })
  )

  const db = {
    getNextCrudTransaction: async () => {
      const crud = queue[0]
      if (!crud) return null
      return { crud, complete: async () => void queue.shift() }
    },
    getAll: async (sql: string, params: unknown[]) =>
      sqlite.prepare(sql).all(...params),
    getOptional: async (sql: string, params: unknown[]) =>
      sqlite.prepare(sql).get(...params) ?? null
  } as unknown as CommonPowerSyncDatabase
  return { db, pending: () => queue.length }
}

// Simulates a real sync queue across multiple uploadData() calls.
// `getNextCrudTransaction()` returns the head of the queue. A transaction
// is only removed once its own `complete()` is awaited — mirroring the
// PowerSync SDK, which keeps re-delivering the same tx until `complete()`
// advances the queue. Tests can peek at `pending` to assert drain state.
function fakeQueuedDatabase(queue: FakeCrudOp[][]): {
  db: CommonPowerSyncDatabase
  pending: () => number
  snapshot: ReturnType<typeof fakeCrudTransaction>[]
} {
  const live = queue.map(ops => {
    const tx = fakeCrudTransaction(ops)
    tx.complete = jest.fn().mockImplementation(async () => {
      if (live[0] === tx) live.shift()
    }) as unknown as typeof tx.complete
    return tx
  })
  const snapshot = [...live]
  const db = {
    getNextCrudTransaction: jest
      .fn()
      .mockImplementation(async () => live[0] ?? null)
  } as unknown as CommonPowerSyncDatabase
  return { db, pending: () => live.length, snapshot }
}

// ── Lifecycle ───────────────────────────────────────────────────────────────

let consoleErrorSpy: jest.SpyInstance
let outbox: SyncOutbox

beforeEach(() => {
  outbox = createSyncOutbox({ now: () => 1_700_000_000_000 })
  consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  consoleErrorSpy.mockRestore()
})

// ── fetchCredentials ────────────────────────────────────────────────────────

describe('createPowerSyncConnector — fetchCredentials', () => {
  it('returns credentials from transport on first call', async () => {
    const transport = fakeTransport()
    const connector = createPowerSyncConnector({ transport, outbox })

    const creds = await connector.fetchCredentials()

    expect(creds).toMatchObject({
      endpoint: 'https://ps.test.local',
      token: 'tok_test'
    })
    expect(transport.calls.token).toBe(1)
  })

  it('asks the server every time, as the SDK requires', async () => {
    let counter = 0
    const transport = fakeTransport({
      token: async () => ({
        ...defaultCredentials(),
        token: `tok_${++counter}`
      })
    })
    const connector = createPowerSyncConnector({ transport, outbox })

    expect((await connector.fetchCredentials())?.token).toBe('tok_1')
    expect((await connector.fetchCredentials())?.token).toBe('tok_2')
  })

  it('calls onAuthExpired on an auth error', async () => {
    const onAuthExpired = jest.fn()
    const transport = fakeTransport({
      token: async () => {
        throw new ORPCError('UNAUTHORIZED', { message: 'Unauthorized' })
      }
    })
    const connector = createPowerSyncConnector({
      transport,
      outbox,
      onAuthExpired
    })

    await expect(connector.fetchCredentials()).rejects.toThrow('Unauthorized')
    expect(onAuthExpired).toHaveBeenCalledTimes(1)
  })

  it('throws non-auth errors without firing onAuthExpired', async () => {
    const onAuthExpired = jest.fn()
    const transport = fakeTransport({
      token: async () => {
        throw new Error('server down')
      }
    })
    const connector = createPowerSyncConnector({
      transport,
      outbox,
      onAuthExpired
    })

    await expect(connector.fetchCredentials()).rejects.toThrow('server down')
    expect(onAuthExpired).not.toHaveBeenCalled()
  })
})

// ── uploadData ──────────────────────────────────────────────────────────────

describe('createPowerSyncConnector — uploadData', () => {
  it('returns early when there is no pending transaction', async () => {
    const transport = fakeTransport()
    const connector = createPowerSyncConnector({ transport, outbox })

    await connector.uploadData(fakeDatabase(null))

    expect(transport.calls.writes).toHaveLength(0)
  })

  it('maps CRUD ops and calls applyWrite for each, completing on success', async () => {
    const transport = fakeTransport()
    const connector = createPowerSyncConnector({ transport, outbox })
    const tx = fakeCrudTransaction([
      { op: UpdateType.DELETE, table: 'session', id: 'id1' },
      {
        op: UpdateType.PATCH,
        table: 'generator',
        id: 'id2',
        opData: { name: 'G1' }
      },
      {
        op: UpdateType.PUT,
        table: 'organization',
        id: 'id3',
        opData: { name: 'Org' }
      }
    ])

    await connector.uploadData(fakeDatabase(tx))

    expect(transport.calls.writes).toEqual([
      { table: 'session', op: 'delete', id: 'id1', data: undefined },
      { table: 'generator', op: 'update', id: 'id2', data: { name: 'G1' } },
      { table: 'organization', op: 'insert', id: 'id3', data: { name: 'Org' } }
    ])
    expect(tx.complete).toHaveBeenCalledTimes(1)
  })

  it('sinks structured rejection and completes the transaction', async () => {
    const transport = fakeTransport({
      applyWrite: async () => ({
        ok: false,
        rejection: { table: 'generator', message: 'FK violation' }
      })
    })
    const connector = createPowerSyncConnector({ transport, outbox })
    const tx = fakeCrudTransaction([
      { op: UpdateType.PUT, table: 'generator', id: 'g1', opData: {} }
    ])

    await connector.uploadData(fakeDatabase(tx))

    expect(outbox.getRejections()).toEqual([
      {
        table: 'generator',
        op: 'insert',
        id: 'g1',
        reason: 'FK violation',
        timestamp: 1_700_000_000_000
      }
    ])
    expect(tx.complete).toHaveBeenCalledTimes(1)
  })

  it('sinks { ok: false, error } and completes the transaction', async () => {
    const transport = fakeTransport({
      applyWrite: async () => ({ ok: false, error: 'something went wrong' })
    })
    const connector = createPowerSyncConnector({ transport, outbox })
    const tx = fakeCrudTransaction([
      { op: UpdateType.PATCH, table: 'session', id: 's1', opData: { a: 1 } }
    ])

    await connector.uploadData(fakeDatabase(tx))

    expect(outbox.getRejections()).toEqual([
      {
        table: 'session',
        op: 'update',
        id: 's1',
        reason: 'something went wrong',
        timestamp: 1_700_000_000_000
      }
    ])
    expect(tx.complete).toHaveBeenCalledTimes(1)
  })

  it('records a fallback rejection if server returns ok:false without rejection or error', async () => {
    // Safety net: server should never drift from the contract, but if
    // it does, we record a generic rejection rather than silently drop.
    const transport = fakeTransport({
      applyWrite: async () => ({ ok: false }) as unknown as ApplyWriteResult
    })
    const connector = createPowerSyncConnector({ transport, outbox })
    const tx = fakeCrudTransaction([
      { op: UpdateType.PUT, table: 'generator', id: 'g1', opData: {} }
    ])

    await connector.uploadData(fakeDatabase(tx))

    expect(outbox.getRejections()).toEqual([
      {
        table: 'generator',
        op: 'insert',
        id: 'g1',
        reason:
          'Server returned ok:false without structured rejection or error',
        timestamp: 1_700_000_000_000
      }
    ])
    expect(tx.complete).toHaveBeenCalledTimes(1)
  })

  it('re-throws network errors without completing the transaction', async () => {
    const transport = fakeTransport({
      applyWrite: async () => {
        throw new Error('network timeout')
      }
    })
    const connector = createPowerSyncConnector({ transport, outbox })
    const tx = fakeCrudTransaction([
      { op: UpdateType.PUT, table: 'session', id: 's1', opData: {} }
    ])

    await expect(connector.uploadData(fakeDatabase(tx))).rejects.toThrow(
      'network timeout'
    )

    expect(tx.complete).not.toHaveBeenCalled()
    expect(outbox.getRejections()).toEqual([])
  })

  it('fires onAuthExpired and re-throws on ORPCError UNAUTHORIZED', async () => {
    const onAuthExpired = jest.fn()
    const transport = fakeTransport({
      applyWrite: async () => {
        throw new ORPCError('UNAUTHORIZED', { message: 'Unauthorized' })
      }
    })
    const connector = createPowerSyncConnector({
      transport,
      outbox,
      onAuthExpired
    })
    const tx = fakeCrudTransaction([
      { op: UpdateType.PUT, table: 'session', id: 's1', opData: {} }
    ])

    await expect(connector.uploadData(fakeDatabase(tx))).rejects.toThrow(
      'Unauthorized'
    )
    expect(onAuthExpired).toHaveBeenCalledTimes(1)
    expect(tx.complete).not.toHaveBeenCalled()
  })

  it('keeps the whole transaction queued on a 403, which our own API never sends', async () => {
    // A firewall or proxy block is temporary. Dropping on it lost every op of
    // the transaction while recording only one.
    let blocked = true
    const transport = fakeTransport({
      applyWrite: async () => {
        if (blocked) throw new ORPCError('FORBIDDEN', { message: 'Forbidden' })
        return { ok: true }
      }
    })
    const onAuthExpired = jest.fn()
    const connector = createPowerSyncConnector({
      transport,
      outbox,
      onAuthExpired
    })
    const { db, pending } = fakeQueuedDatabase([
      [
        { op: UpdateType.PUT, table: 'generators', id: 'g1', opData: {} },
        {
          op: UpdateType.PUT,
          table: 'maintenance_templates',
          id: 't1',
          opData: {}
        }
      ]
    ])

    await expect(connector.uploadData(db)).rejects.toThrow('Forbidden')
    expect(onAuthExpired).not.toHaveBeenCalled()
    expect(pending()).toBe(1)
    expect(outbox.getRejections()).toEqual([])

    blocked = false
    await connector.uploadData(db)
    expect(pending()).toBe(0)
    expect(transport.calls.writes.map(w => w.id)).toEqual(['g1', 'g1', 't1'])
  })

  it('processes a mixed batch: issues every write, completes once, sinks only rejections', async () => {
    // A single crud transaction with several ops — some succeed, one is
    // structurally rejected. All writes must be issued in order, the
    // rejection recorded, and the transaction completed exactly once so
    // the sync queue advances past every op together.
    const transport = fakeTransport({
      applyWrite: async write =>
        write.id === 'g2'
          ? {
              ok: false,
              rejection: { table: 'generator', message: 'fk missing' }
            }
          : { ok: true }
    })
    const connector = createPowerSyncConnector({ transport, outbox })
    const tx = fakeCrudTransaction([
      { op: UpdateType.PUT, table: 'generator', id: 'g1', opData: { n: 1 } },
      { op: UpdateType.PUT, table: 'generator', id: 'g2', opData: { n: 2 } },
      { op: UpdateType.PATCH, table: 'generator', id: 'g3', opData: { n: 3 } }
    ])

    await connector.uploadData(fakeDatabase(tx))

    expect(transport.calls.writes.map(w => w.id)).toEqual(['g1', 'g2', 'g3'])
    expect(tx.complete).toHaveBeenCalledTimes(1)
    expect(outbox.getRejections()).toEqual([
      {
        table: 'generator',
        op: 'insert',
        id: 'g2',
        reason: 'fk missing',
        timestamp: 1_700_000_000_000
      }
    ])
  })

  it('offline→online recovery: SDK retry drains the same tx after a transient network error', async () => {
    // Simulates PowerSync's retry-with-backoff contract end-to-end across
    // two uploadData calls. First call throws (network) and must not
    // advance the queue. The SDK calls us again once connectivity is
    // back; the same transaction is re-delivered, succeeds, and the
    // queue drains.
    let offline = true
    const transport = fakeTransport({
      applyWrite: async () => {
        if (offline) throw new Error('network timeout')
        return { ok: true }
      }
    })
    const connector = createPowerSyncConnector({ transport, outbox })
    const { db, pending, snapshot } = fakeQueuedDatabase([
      [{ op: UpdateType.PUT, table: 'generator', id: 'g1', opData: { n: 1 } }]
    ])

    await expect(connector.uploadData(db)).rejects.toThrow('network timeout')
    expect(pending()).toBe(1)
    expect(snapshot[0].complete).not.toHaveBeenCalled()

    offline = false
    await connector.uploadData(db)

    expect(pending()).toBe(0)
    expect(snapshot[0].complete).toHaveBeenCalledTimes(1)
    expect(transport.calls.writes.map(w => w.id)).toEqual(['g1', 'g1'])
    expect(outbox.getRejections()).toEqual([])
  })

  it('multi-transaction drain: each uploadData call completes one tx, queue advances in order', async () => {
    // PowerSync delivers one crud transaction per uploadData call. After
    // connectivity returns, the SDK calls uploadData repeatedly until
    // getNextCrudTransaction yields null. This test drives that loop and
    // asserts ordering + single-complete-per-tx semantics.
    const transport = fakeTransport()
    const connector = createPowerSyncConnector({ transport, outbox })
    const { db, pending, snapshot } = fakeQueuedDatabase([
      [{ op: UpdateType.PUT, table: 'generator', id: 'g1', opData: {} }],
      [
        { op: UpdateType.PATCH, table: 'generator', id: 'g2', opData: { a: 1 } }
      ],
      [{ op: UpdateType.DELETE, table: 'generator', id: 'g3' }]
    ])

    await connector.uploadData(db)
    expect(pending()).toBe(2)
    await connector.uploadData(db)
    expect(pending()).toBe(1)
    await connector.uploadData(db)
    expect(pending()).toBe(0)

    // One final no-op call after drain — exercises the early-return path.
    await connector.uploadData(db)

    expect(transport.calls.writes.map(w => ({ id: w.id, op: w.op }))).toEqual([
      { id: 'g1', op: 'insert' },
      { id: 'g2', op: 'update' },
      { id: 'g3', op: 'delete' }
    ])
    for (const tx of snapshot) expect(tx.complete).toHaveBeenCalledTimes(1)
  })

  it('regression guard: unknown error re-throws without completing or sinking', async () => {
    // The bug fix. On the pre-refactor code, an unrecognised error was
    // classified as permanent-failure and the upload loop called
    // `transaction.complete()`, silently dropping the op from the sync
    // queue. The safe default is *retry*: re-throw so PowerSync's SDK
    // backs off and replays the transaction.
    const transport = fakeTransport({
      applyWrite: async () => {
        throw new Error('totally weird error')
      }
    })
    const connector = createPowerSyncConnector({ transport, outbox })
    const tx = fakeCrudTransaction([
      { op: UpdateType.PUT, table: 'generator', id: 'g1', opData: {} }
    ])

    await expect(connector.uploadData(fakeDatabase(tx))).rejects.toThrow(
      'totally weird error'
    )

    expect(tx.complete).not.toHaveBeenCalled()
    expect(outbox.getRejections()).toEqual([])
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[sync] upload failed',
      expect.objectContaining({
        lastOp: { table: 'generator', op: 'insert', id: 'g1' }
      })
    )
  })

  it('records nothing when a transaction fails after one of its ops was rejected', async () => {
    let offline = true
    const transport = fakeTransport({
      applyWrite: async write => {
        if (write.id === 'g1') return { ok: false, error: 'SOME_CODE' }
        if (offline) throw new Error('network timeout')
        return { ok: true }
      }
    })
    const connector = createPowerSyncConnector({ transport, outbox })
    const { db } = fakeQueuedDatabase([
      [
        { op: UpdateType.PUT, table: 'generators', id: 'g1', opData: {} },
        { op: UpdateType.PUT, table: 'generators', id: 'g2', opData: {} }
      ]
    ])

    await expect(connector.uploadData(db)).rejects.toThrow('network timeout')
    expect(outbox.getRejections()).toEqual([])

    offline = false
    await connector.uploadData(db)
    expect(outbox.getRejections()).toHaveLength(1)
  })

  it('skips updates that change nothing', async () => {
    const transport = fakeTransport()
    const connector = createPowerSyncConnector({ transport, outbox })
    const tx = fakeCrudTransaction([
      { op: UpdateType.PATCH, table: 'generators', id: 'g1', opData: {} }
    ])

    await connector.uploadData(fakeDatabase(tx))

    expect(transport.calls.writes).toEqual([])
    expect(tx.complete).toHaveBeenCalledTimes(1)
  })
})

describe('createPowerSyncConnector — stalled requests', () => {
  // Like a request on a dead connection: only its signal can end it.
  const neverAnswer = (_input: unknown, options?: { signal?: AbortSignal }) =>
    new Promise<never>((_resolve, reject) => {
      const fail = () => reject(new Error('Aborted'))
      if (options?.signal?.aborted) fail()
      else options?.signal?.addEventListener('abort', fail)
    })
  const applyWriteMock = jest.mocked(rpcClient.powersync.applyWrite)
  const tokenMock = jest.mocked(rpcClient.powersync.token)

  beforeEach(() => {
    applyWriteMock.mockReset()
    tokenMock.mockReset()
  })

  it('abortSyncRequests ends a stalled upload, keeps it queued and lets the next connector send it', async () => {
    applyWriteMock.mockImplementationOnce(neverAnswer)
    const { db, pending } = fakeQueuedDatabase([
      [
        { op: UpdateType.PUT, table: 'generators', id: 'g1', opData: {} },
        { op: UpdateType.PUT, table: 'generators', id: 'g2', opData: {} }
      ]
    ])

    const upload = createPowerSyncConnector({ outbox }).uploadData(db)
    const failure = expect(upload).rejects.toThrow('Aborted')
    await new Promise(process.nextTick)
    abortSyncRequests()
    await failure

    expect(applyWriteMock).toHaveBeenCalledTimes(1)
    expect(pending()).toBe(1)

    applyWriteMock.mockImplementation(async (_input, options) => {
      if (options?.signal?.aborted) throw new Error('Aborted')
      return { ok: true }
    })
    await createPowerSyncConnector({ outbox }).uploadData(db)
    expect(pending()).toBe(0)
  })

  it('abortSyncRequests ends a stalled token request', async () => {
    tokenMock.mockImplementationOnce(neverAnswer)
    const onAuthExpired = jest.fn()

    const connector = createPowerSyncConnector({ outbox, onAuthExpired })
    const failure = expect(connector.fetchCredentials()).rejects.toThrow(
      'Aborted'
    )
    abortSyncRequests()
    await failure

    expect(onAuthExpired).not.toHaveBeenCalled()
  })

  describe('time limit', () => {
    let limits: AbortController[]
    let timeoutSpy: jest.SpyInstance

    beforeEach(() => {
      limits = []
      timeoutSpy = jest.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
        const limit = new AbortController()
        limits.push(limit)
        return limit.signal
      })
    })

    afterEach(() => {
      timeoutSpy.mockRestore()
    })

    it('gives up on an upload without an answer and keeps it queued', async () => {
      applyWriteMock
        .mockResolvedValueOnce({ ok: false, error: 'SOME_CODE' })
        .mockImplementationOnce(neverAnswer)
      const onAuthExpired = jest.fn()
      const { db, pending } = fakeQueuedDatabase([
        [
          { op: UpdateType.PUT, table: 'generators', id: 'g1', opData: {} },
          { op: UpdateType.PUT, table: 'generators', id: 'g2', opData: {} }
        ]
      ])

      const connector = createPowerSyncConnector({ outbox, onAuthExpired })
      const failure = expect(connector.uploadData(db)).rejects.toThrow(
        'Aborted'
      )
      await new Promise(setImmediate)
      // Each write has its own limit.
      expect(timeoutSpy.mock.calls).toEqual([[30_000], [30_000]])
      limits[1].abort()
      await failure

      expect(pending()).toBe(1)
      expect(outbox.getRejections()).toEqual([])
      expect(onAuthExpired).not.toHaveBeenCalled()
    })

    it('gives up on a token request without an answer', async () => {
      tokenMock.mockImplementationOnce(neverAnswer)
      const onAuthExpired = jest.fn()

      const connector = createPowerSyncConnector({ outbox, onAuthExpired })
      const failure = expect(connector.fetchCredentials()).rejects.toThrow(
        'Aborted'
      )
      limits[0].abort()
      await failure

      expect(timeoutSpy).toHaveBeenCalledWith(30_000)
      expect(onAuthExpired).not.toHaveBeenCalled()
    })
  })
})

describe('createPowerSyncConnector — default transport', () => {
  const applyWriteMock = jest.mocked(rpcClient.powersync.applyWrite)
  const tokenMock = jest.mocked(rpcClient.powersync.token)

  it('sends every field of a write to the server', async () => {
    applyWriteMock.mockReset().mockResolvedValue({ ok: true })
    const tx = fakeCrudTransaction([
      {
        op: UpdateType.PUT,
        table: 'generators',
        id: 'g1',
        opData: { title: 'Honda' }
      },
      { op: UpdateType.DELETE, table: 'generators', id: 'g2' }
    ])

    await createPowerSyncConnector({ outbox }).uploadData(fakeDatabase(tx))

    expect(applyWriteMock.mock.calls.map(([input]) => input)).toEqual([
      { table: 'generators', op: 'insert', id: 'g1', data: { title: 'Honda' } },
      { table: 'generators', op: 'delete', id: 'g2', data: undefined }
    ])
  })

  it('turns the token response into credentials', async () => {
    const expiresAt = '2026-07-04T18:05:00.000Z'
    tokenMock.mockReset().mockResolvedValue({
      endpoint: 'https://ps.test.local',
      token: 'tok',
      expiresAt
    })

    expect(
      await createPowerSyncConnector({ outbox }).fetchCredentials()
    ).toEqual({
      endpoint: 'https://ps.test.local',
      token: 'tok',
      expiresAt: new Date(expiresAt)
    })
  })
})

describe('createPowerSyncConnector — cascaded deletes', () => {
  const del = (
    table: string,
    id: string,
    previousValues?: Record<string, unknown>
  ): FakeCrudOp => ({ op: UpdateType.DELETE, table, id, previousValues })

  async function uploadedIds(ops: FakeCrudOp[]) {
    const transport = fakeTransport()
    const connector = createPowerSyncConnector({ transport, outbox })
    await connector.uploadData(fakeDatabase(fakeCrudTransaction(ops)))
    return transport.calls.writes.map(w => w.id)
  }

  it('uploads only the organization when its whole tree is deleted', async () => {
    expect(
      await uploadedIds([
        del('generator_sessions', 's1', { generator_id: 'g1' }),
        del('generator_user_assignments', 'a1', {
          generator_id: 'g1',
          user_id: 'u1'
        }),
        del('maintenance_records', 'r1', {
          generator_id: 'g1',
          template_id: 't1'
        }),
        del('maintenance_templates', 't1', { generator_id: 'g1' }),
        del('generators', 'g1', { organization_id: 'o1' }),
        del('invitations', 'i1', { organization_id: 'o1' }),
        del('organization_members', 'm1', { organization_id: 'o1' }),
        del('organizations', 'o1', {})
      ])
    ).toEqual(['o1'])
  })

  it('uploads only the template when a template and its records are deleted', async () => {
    expect(
      await uploadedIds([
        del('maintenance_records', 'r1', {
          generator_id: 'g1',
          template_id: 't1'
        }),
        del('maintenance_templates', 't1', { generator_id: 'g1' })
      ])
    ).toEqual(['t1'])
  })

  it('still uploads a delete whose parent stays or is unknown', async () => {
    expect(
      await uploadedIds([
        del('generator_sessions', 'other', { generator_id: 'g2' }),
        del('generator_sessions', 'queued-before-upgrade'),
        del('generators', 'g1', { organization_id: 'o1' })
      ])
    ).toEqual(['other', 'queued-before-upgrade', 'g1'])
  })

  it('uploads the deletes of a member leaving an organization in order', async () => {
    expect(
      await uploadedIds([
        del('organization_members', 'm1', { organization_id: 'o1' }),
        del('generator_user_assignments', 'a1', { generator_id: 'g1' })
      ])
    ).toEqual(['m1', 'a1'])
  })
})

describe('createPowerSyncConnector — runs finished offline', () => {
  const start = (id: string): FakeCrudOp => ({
    op: UpdateType.PUT,
    table: 'generator_sessions',
    id,
    opData: { generator_id: 'g1', started_at: '10:00' }
  })
  const patch = (id: string, opData: Record<string, unknown>): FakeCrudOp => ({
    op: UpdateType.PATCH,
    table: 'generator_sessions',
    id,
    opData
  })

  it('uploads the start with the stop and edit queued behind it', async () => {
    const transport = fakeTransport()
    const connector = createPowerSyncConnector({ transport, outbox })
    const { db, pending } = sqliteQueueDatabase([
      [start('s1')],
      [patch('other', { stopped_at: '23:00' })],
      [patch('s1', { stopped_at: '11:00', stopped_by_user_id: 'u1' })],
      [patch('s1', { started_at: '09:30', stopped_at: '11:15' })]
    ])

    await connector.uploadData(db)

    expect(transport.calls.writes).toEqual([
      {
        table: 'generator_sessions',
        op: 'insert',
        id: 's1',
        data: {
          generator_id: 'g1',
          started_at: '09:30',
          stopped_at: '11:15',
          stopped_by_user_id: 'u1'
        }
      }
    ])
    // The edits stay queued and replay on their own.
    expect(pending()).toBe(3)
  })

  it('never sends an outdated half of the times after the insert', async () => {
    const transport = fakeTransport()
    const connector = createPowerSyncConnector({ transport, outbox })
    const { db, pending } = sqliteQueueDatabase([
      [patch('s1', { started_at: 'today 19:00' })],
      [patch('s1', { started_at: 'mon 19:00', stopped_at: 'mon 20:30' })]
    ])

    await connector.uploadData(db)

    expect(transport.calls.writes.map(write => write.data)).toEqual([
      { started_at: 'mon 19:00', stopped_at: 'mon 20:30' }
    ])
    expect(pending()).toBe(1)
  })

  it('sends a stop without the edits made after it', async () => {
    const transport = fakeTransport()
    const connector = createPowerSyncConnector({ transport, outbox })
    const stop = { stopped_at: '11:00', stopped_by_user_id: 'u1' }
    const { db } = sqliteQueueDatabase([
      [patch('s1', stop)],
      [patch('s1', { started_at: '09:30' })]
    ])

    await connector.uploadData(db)

    expect(transport.calls.writes.map(write => write.data)).toEqual([stop])
  })

  it('uploads a run that is still going without a stop', async () => {
    const transport = fakeTransport()
    const connector = createPowerSyncConnector({ transport, outbox })
    const { db } = sqliteQueueDatabase([
      [patch('s1', { stopped_at: 'stale' })],
      [start('s1')]
    ])

    await connector.uploadData(db)
    await connector.uploadData(db)

    expect(transport.calls.writes[1].data).toEqual({
      generator_id: 'g1',
      started_at: '10:00'
    })
  })

  it('reports a refused run once, not again for its queued stop', async () => {
    const transport = fakeTransport({
      applyWrite: async ({ op }) => ({
        ok: false,
        error:
          op === 'insert' ? 'NOT_AUTHORIZED_FOR_GENERATOR' : 'SESSION_NOT_FOUND'
      })
    })
    const connector = createPowerSyncConnector({ transport, outbox })
    const { db, pending } = sqliteQueueDatabase(
      [[start('s1')], [patch('s1', { stopped_at: '11:00' })]],
      { generators: [{ id: 'g1', title: 'Honda' }] }
    )

    await connector.uploadData(db)
    await connector.uploadData(db)

    expect(pending()).toBe(0)
    expect(outbox.getRejections()).toMatchObject([
      { op: 'insert', id: 's1', reason: 'NOT_AUTHORIZED_FOR_GENERATOR' }
    ])
  })
})

describe('createPowerSyncConnector — rejected item names', () => {
  async function rejectedItem(
    op: FakeCrudOp,
    tables?: Parameters<typeof sqliteQueueDatabase>[1]
  ) {
    const transport = fakeTransport({
      applyWrite: async () => ({ ok: false, error: 'SOME_CODE' })
    })
    const connector = createPowerSyncConnector({ transport, outbox })
    await connector.uploadData(sqliteQueueDatabase([[op]], tables).db)
    return outbox.getRejections()[0].item
  }

  it('uses the name in the change itself', async () => {
    expect(
      await rejectedItem({
        op: UpdateType.PUT,
        table: 'generators',
        id: 'g1',
        opData: { title: 'Honda' }
      })
    ).toBe('Honda')
  })

  it('uses the old name for a rejected rename', async () => {
    expect(
      await rejectedItem({
        op: UpdateType.PATCH,
        table: 'organizations',
        id: 'o1',
        opData: { name: 'New' },
        previousValues: { name: 'Old' }
      })
    ).toBe('Old')
  })

  it.each([
    ['maintenance_templates', 'task_name'],
    ['invitations', 'invitee_email']
  ])('names %s after its own %s', async (table, column) => {
    expect(
      await rejectedItem({
        op: UpdateType.PUT,
        table,
        id: 'x',
        opData: { [column]: 'Label' }
      })
    ).toBe('Label')
  })

  it('names a run after its generator, also when the run was deleted', async () => {
    expect(
      await rejectedItem(
        {
          op: UpdateType.DELETE,
          table: 'generator_sessions',
          id: 's1',
          previousValues: { generator_id: 'g1' }
        },
        { generators: [{ id: 'g1', title: 'Honda' }] }
      )
    ).toBe('Honda')
  })

  it.each([
    [
      'maintenance_records',
      'template_id',
      'maintenance_templates',
      'task_name'
    ],
    ['generator_user_assignments', 'user_id', 'user', 'name'],
    ['organization_members', 'organization_id', 'organizations', 'name']
  ])('names %s after the row in %s', async (table, column, source, name) => {
    expect(
      await rejectedItem(
        { op: UpdateType.PUT, table, id: 'x', opData: { [column]: 'y' } },
        { [source]: [{ id: 'y', [name]: 'Label' }] }
      )
    ).toBe('Label')
  })
})

describe('createPowerSyncConnector — times of rejected runs and records', () => {
  async function rejection(transactions: FakeCrudOp[][]) {
    const transport = fakeTransport({
      applyWrite: async () => ({ ok: false, error: 'SOME_CODE' })
    })
    const connector = createPowerSyncConnector({ transport, outbox })
    const { db } = sqliteQueueDatabase(transactions, {
      generators: [{ id: 'g1', title: 'Honda' }],
      maintenance_templates: [{ id: 't1', task_name: 'Oil change' }]
    })
    await connector.uploadData(db)
    return outbox.getRejections()[0]
  }

  it('keeps the start and the stop of a run finished offline', async () => {
    expect(
      await rejection([
        [
          {
            op: UpdateType.PUT,
            table: 'generator_sessions',
            id: 's1',
            opData: { generator_id: 'g1', started_at: '2026-07-04T18:05:00Z' }
          }
        ],
        [
          {
            op: UpdateType.PATCH,
            table: 'generator_sessions',
            id: 's1',
            opData: { stopped_at: '2026-07-04T19:40:00Z' }
          }
        ]
      ])
    ).toMatchObject({
      item: 'Honda',
      occurredAt: Date.UTC(2026, 6, 4, 18, 5),
      endedAt: Date.UTC(2026, 6, 4, 19, 40)
    })
  })

  it('keeps the times a run had before a rejected edit', async () => {
    expect(
      await rejection([
        [
          {
            op: UpdateType.PATCH,
            table: 'generator_sessions',
            id: 's1',
            opData: { started_at: '2026-07-04T10:00:00Z' },
            previousValues: {
              generator_id: 'g1',
              started_at: '2026-07-04T18:05:00Z',
              stopped_at: '2026-07-04T19:40:00Z'
            }
          }
        ]
      ])
    ).toMatchObject({
      occurredAt: Date.UTC(2026, 6, 4, 18, 5),
      endedAt: Date.UTC(2026, 6, 4, 19, 40)
    })
  })

  it('keeps the stop time of a rejected stop', async () => {
    expect(
      await rejection([
        [
          {
            op: UpdateType.PATCH,
            table: 'generator_sessions',
            id: 's1',
            opData: {
              stopped_at: '2026-07-04T19:40:00Z',
              stopped_by_user_id: 'u1'
            },
            previousValues: {
              generator_id: 'g1',
              started_at: '2026-07-04T18:05:00.123456Z',
              stopped_at: null,
              stopped_by_user_id: null
            }
          }
        ]
      ])
    ).toMatchObject({
      occurredAt: Date.UTC(2026, 6, 4, 18, 5, 0, 123),
      endedAt: Date.UTC(2026, 6, 4, 19, 40)
    })
  })

  it('keeps the time of a maintenance record', async () => {
    expect(
      await rejection([
        [
          {
            op: UpdateType.PUT,
            table: 'maintenance_records',
            id: 'r1',
            opData: { template_id: 't1', performed_at: '2026-07-04T18:05:00Z' }
          }
        ]
      ])
    ).toMatchObject({
      item: 'Oil change',
      occurredAt: Date.UTC(2026, 6, 4, 18, 5)
    })
  })

  it('leaves out a time that cannot be read, so the stored list stays valid', async () => {
    await rejection([
      [
        {
          op: UpdateType.PUT,
          table: 'generator_sessions',
          id: 's1',
          opData: { generator_id: 'g1', started_at: 'not-a-date' }
        }
      ]
    ])
    expect(createSyncOutbox().getRejections()).toMatchObject([
      { id: 's1', item: 'Honda' }
    ])
  })
})
