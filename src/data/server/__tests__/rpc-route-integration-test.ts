import { inspect } from 'node:util'

import { sql } from 'drizzle-orm'

import { organizations, session } from '@/data/server/db-schema'
import {
  closeServerDatabase,
  createTestServerDatabase,
  resetServerDatabase
} from '@/data/server/api/routers/powersync/__tests__/test-server-db'

const mockDatabase: { current: object } = { current: {} }

jest.mock('@/env', () => {
  // Password sign-up only exists in development.
  Object.assign(globalThis, { __DEV__: true })
  return {
    env: {
      BETTER_AUTH_URL: 'https://svitlo.test',
      BETTER_AUTH_SECRET: 'a-test-secret-that-is-at-least-32-characters',
      POWERSYNC_PRIVATE_KEY: 'test-powersync-private-key-at-least-32-chars',
      POWERSYNC_URL: 'https://powersync.example.test'
    }
  }
})
jest.mock('@/data/server', () => ({
  db: new Proxy({}, { get: (_, key) => Reflect.get(mockDatabase.current, key) })
}))

import { POST } from '@/app/api/rpc/[...rest]+api'
import { handleAuthRequest } from '@/data/server/auth'

let db: Awaited<ReturnType<typeof createTestServerDatabase>>['db']

// Starting the in-memory Postgres is slow on a busy machine.
jest.setTimeout(30_000)

beforeAll(async () => {
  ;({ db } = await createTestServerDatabase())
  mockDatabase.current = db
})
beforeEach(async () => {
  await resetServerDatabase()
  jest.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => jest.restoreAllMocks())
afterAll(closeServerDatabase)

const post = (path: string, body: object, headers = {}) =>
  new Request(`https://svitlo.test${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body)
  })

const rpc = (cookie: string, procedure: string, input?: object) =>
  POST(post(`/api/rpc/${procedure}`, { json: input }, { cookie }))

async function signUp() {
  const response = await handleAuthRequest(
    post('/api/auth/sign-up/email', {
      name: 'Someone',
      email: 'someone@test.com',
      password: 'correct horse battery'
    })
  )
  return response.headers
    .getSetCookie()
    .map(setCookie => setCookie.split(';')[0])
    .join('; ')
}

it('refuses a session cookie that is still cached as soon as the account is deleted', async () => {
  const cookie = await signUp()
  expect(cookie).toContain('session_data=')

  expect((await rpc(cookie, 'user/deleteAccount', {})).status).toBe(200)

  const write = await rpc(cookie, 'powersync/applyWrite', {
    table: 'organizations',
    op: 'insert',
    id: crypto.randomUUID(),
    data: { name: 'Late', created_at: new Date().toISOString() }
  })
  const token = await rpc(cookie, 'powersync/token')
  expect([write.status, token.status]).toEqual([401, 401])
  expect(await db.select().from(organizations)).toEqual([])
})

it('answers a failed session lookup with a 500 and keeps the token out of the logs', async () => {
  const cookie = await signUp()
  const [{ token }] = await db.select().from(session)
  expect(cookie).toContain(token)

  await db.execute(sql`ALTER TABLE "session" RENAME TO "session_away"`)
  try {
    expect((await rpc(cookie, 'powersync/token')).status).toBe(500)
  } finally {
    await db.execute(sql`ALTER TABLE "session_away" RENAME TO "session"`)
  }

  const logged = inspect(jest.mocked(console.error).mock.calls, { depth: null })
  expect(logged).toContain('[rpc] session lookup failed:')
  expect(logged).not.toContain(token)
})
