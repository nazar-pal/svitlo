import {
  closeServerDatabase,
  createTestServerDatabase,
  resetServerDatabase
} from '@/data/server/api/routers/powersync/__tests__/test-server-db'

const mockDatabase: { current: object } = { current: {} }
const mockCreateContact = jest.fn()

jest.mock('@/env', () => ({ env: {} }))
jest.mock('@/data/server', () => ({
  db: new Proxy({}, { get: (_, key) => Reflect.get(mockDatabase.current, key) })
}))
jest.mock('resend', () => ({
  Resend: class {
    contacts = { create: mockCreateContact }
  }
}))

import { POST } from '@/app/api/waitlist+api'
import { rateLimits } from '@/data/server/db-schema/rate-limits'
import { env } from '@/env'

// Starting the in-memory Postgres is slow on a busy machine.
jest.setTimeout(30_000)

let database: Awaited<ReturnType<typeof createTestServerDatabase>>['db']

beforeAll(async () => {
  database = (await createTestServerDatabase()).db
  mockDatabase.current = database
})
beforeEach(async () => {
  await resetServerDatabase()
  mockCreateContact.mockReset().mockResolvedValue({ error: null })
  Object.assign(env, {
    RESEND_API_KEY: 'key',
    RESEND_WAITLIST_SEGMENT_ID: 'segment'
  })
})
afterEach(() => jest.restoreAllMocks())
afterAll(closeServerDatabase)

const join = (headers: Record<string, string> = {}, email = 'a@test.com') =>
  POST(
    new Request('https://svitlo.test/api/waitlist', {
      method: 'POST',
      headers,
      body: JSON.stringify({ email, locale: 'uk' })
    })
  )

describe('POST /api/waitlist', () => {
  it('adds a contact', async () => {
    const response = await join()

    expect(response.status).toBe(200)
    expect(mockCreateContact).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'a@test.com',
        segments: [{ id: 'segment' }]
      })
    )
  })

  it.each([
    [409, 200],
    [500, 500]
  ])('turns a Resend status of %s into %s', async (statusCode, status) => {
    mockCreateContact.mockResolvedValue({ error: { statusCode } })

    expect((await join()).status).toBe(status)
  })

  it('tries again without the locale when Resend does not know it', async () => {
    mockCreateContact.mockResolvedValueOnce({ error: { statusCode: 422 } })

    expect((await join()).status).toBe(200)
    expect(mockCreateContact).toHaveBeenCalledTimes(2)
    expect(mockCreateContact.mock.calls[0][0].properties).toEqual({
      locale: 'uk'
    })
    expect(mockCreateContact.mock.calls[1][0]).not.toHaveProperty('properties')
  })

  it('cannot be flooded by changing X-Forwarded-For', async () => {
    const statuses: number[] = []
    for (let i = 0; i < 6; i++)
      statuses.push(
        (
          await join({
            'x-real-ip': '203.0.113.7',
            'x-forwarded-for': `10.0.0.${i}`
          })
        ).status
      )

    expect(statuses).toEqual([200, 200, 200, 200, 200, 429])
    expect((await join({ 'x-real-ip': '203.0.113.8' })).status).toBe(200)
  })

  it('counts all addresses of one IPv6 connection together', async () => {
    const statuses: number[] = []
    for (let i = 1; i <= 6; i++)
      statuses.push((await join({ 'x-real-ip': `2001:db8:1:2::${i}` })).status)

    expect(statuses).toEqual([200, 200, 200, 200, 200, 429])
  })

  it('does not let one caller use up the daily limit for everyone', async () => {
    const windowStartedAt = new Date()
    await database.insert(rateLimits).values([
      { key: 'waitlist:day:203.0.113.7', count: 20, windowStartedAt },
      { key: 'waitlist:all', count: 499, windowStartedAt }
    ])

    expect((await join({ 'x-real-ip': '203.0.113.7' })).status).toBe(429)
    expect((await join({ 'x-real-ip': '203.0.113.8' })).status).toBe(200)
    // That was the last shared slot of the day.
    expect((await join({ 'x-real-ip': '203.0.113.9' })).status).toBe(429)
    expect(mockCreateContact).toHaveBeenCalledTimes(1)
  })

  it('adds nobody and keeps the address out of the logs when the limits cannot be checked', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation()
    await database.execute(
      `ALTER TABLE rate_limits ADD CONSTRAINT refuse_counts CHECK (false)`
    )

    const response = await join({ 'x-real-ip': '203.0.113.7' }).finally(() =>
      database.execute(`ALTER TABLE rate_limits DROP CONSTRAINT refuse_counts`)
    )
    const logged = consoleError.mock.calls.flat().join('\n')

    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ error: 'Internal server error' })
    expect(mockCreateContact).not.toHaveBeenCalled()
    expect(logged).toContain('refuse_counts')
    expect(logged).not.toContain('params:')
    expect(logged).not.toContain('203.0.113.7')
  })

  it('answers 503 when Resend is not configured', async () => {
    Object.assign(env, { RESEND_API_KEY: undefined })

    expect((await join()).status).toBe(503)
    expect(mockCreateContact).not.toHaveBeenCalled()
  })
})
