import {
  closeServerDatabase,
  createTestServerDatabase,
  resetServerDatabase
} from '@/data/server/api/routers/powersync/__tests__/test-server-db'

import { consumeRateLimit } from '../rate-limit'

let db: Awaited<ReturnType<typeof createTestServerDatabase>>['db']

beforeAll(async () => {
  ;({ db } = await createTestServerDatabase())
})
beforeEach(resetServerDatabase)
afterAll(closeServerDatabase)

const start = new Date('2026-01-01T00:00:00Z')
const at = (ms: number) => new Date(start.getTime() + ms)
const rule = { key: 'ai:user-1', limit: 2, windowMs: 1000 }

describe('consumeRateLimit', () => {
  it('blocks requests over the limit inside one window', async () => {
    expect(await consumeRateLimit(db, { ...rule, now: at(0) })).toBe(true)
    expect(await consumeRateLimit(db, { ...rule, now: at(1) })).toBe(true)
    expect(await consumeRateLimit(db, { ...rule, now: at(2) })).toBe(false)
  })

  it('opens a new window once the old one has elapsed', async () => {
    for (const ms of [0, 1, 2])
      await consumeRateLimit(db, { ...rule, now: at(ms) })

    expect(await consumeRateLimit(db, { ...rule, now: at(1000) })).toBe(true)
    expect(await consumeRateLimit(db, { ...rule, now: at(1001) })).toBe(true)
    expect(await consumeRateLimit(db, { ...rule, now: at(1002) })).toBe(false)
  })

  it('counts each key separately', async () => {
    const single = { ...rule, limit: 1, now: at(0) }
    expect(await consumeRateLimit(db, single)).toBe(true)
    expect(await consumeRateLimit(db, { ...single, key: 'ai:user-2' })).toBe(
      true
    )
  })
})
