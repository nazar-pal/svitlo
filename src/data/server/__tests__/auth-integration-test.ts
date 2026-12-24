import { eq } from 'drizzle-orm'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'

import { rateLimits } from '@/data/server/db-schema/rate-limits'

import {
  account,
  invitations,
  organizationMembers,
  organizations,
  session,
  user
} from '@/data/server/db-schema'
import {
  IDS,
  seedInvitation,
  seedOrg,
  seedUsers
} from '@/data/server/api/routers/powersync/__tests__/seed-server'
import {
  closeServerDatabase,
  createTestServerDatabase,
  resetServerDatabase
} from '@/data/server/api/routers/powersync/__tests__/test-server-db'

const mockDatabase: { current: object } = { current: {} }

jest.mock('@/env', () => ({
  env: {
    BETTER_AUTH_URL: 'https://svitlo.test',
    BETTER_AUTH_SECRET: 'a-test-secret-that-is-at-least-32-characters'
  }
}))
jest.mock('@/data/server', () => ({
  db: new Proxy({}, { get: (_, key) => Reflect.get(mockDatabase.current, key) })
}))

type AppleKeys = Awaited<ReturnType<typeof generateKeyPair>>
type TestDb = Awaited<ReturnType<typeof createTestServerDatabase>>['db']
type Auth = typeof import('../auth')

let db: TestDb
let appleKeys: AppleKeys

function loadAuth(options: { dev: boolean }): Auth {
  Reflect.set(globalThis, '__DEV__', options.dev)
  let loaded: Auth | undefined
  jest.isolateModules(() => {
    loaded = jest.requireActual<Auth>('../auth')
  })
  if (!loaded) throw new Error('auth module did not load')
  return loaded
}

// Starting the in-memory Postgres is slow on a busy machine.
jest.setTimeout(30_000)

beforeAll(async () => {
  ;({ db } = await createTestServerDatabase())
  mockDatabase.current = db
  appleKeys = await generateKeyPair('RS256')
})
beforeEach(async () => {
  await resetServerDatabase()
  const publicKey = await exportJWK(appleKeys.publicKey)
  jest.spyOn(globalThis, 'fetch').mockImplementation(async () =>
    Response.json({
      keys: [{ ...publicKey, kid: 'apple-key', alg: 'RS256' }]
    })
  )
  jest.spyOn(console, 'error').mockImplementation(() => {})
  jest.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => jest.restoreAllMocks())
afterAll(closeServerDatabase)

function post(auth: Auth, path: string, body: object, headers = {}) {
  return auth.handleAuthRequest(
    new Request(`https://svitlo.test/api/auth${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body)
    })
  )
}

const credentials = {
  name: 'Someone',
  email: 'someone@test.com',
  password: 'correct horse battery'
}

async function signInWithApple(auth: Auth, email: string) {
  const token = await new SignJWT({ email, email_verified: true })
    .setProtectedHeader({ alg: 'RS256', kid: 'apple-key' })
    .setIssuer('https://appleid.apple.com')
    .setAudience('com.devnazar.svitlo')
    .setSubject(`apple-${email}`)
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(appleKeys.privateKey)
  return post(auth, '/sign-in/social', {
    provider: 'apple',
    idToken: {
      token,
      user: { name: { firstName: 'Olena', lastName: 'Koval' } }
    }
  })
}

const findUser = (email: string) =>
  db.query.user.findFirst({ where: eq(user.email, email) })

describe('password sign-up', () => {
  it('is refused outside development', async () => {
    const auth = loadAuth({ dev: false })

    const response = await post(auth, '/sign-up/email', credentials)

    expect(response.status).toBe(400)
    expect(await db.select().from(user)).toEqual([])
  })

  it('does not let an existing password account sign in outside development', async () => {
    await post(loadAuth({ dev: true }), '/sign-up/email', credentials)
    // Signing up also signs in.
    await db.delete(session)
    const { email, password } = credentials

    const response = await post(loadAuth({ dev: false }), '/sign-in/email', {
      email,
      password
    })

    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({
      code: 'EMAIL_PASSWORD_DISABLED'
    })
    expect(await db.select().from(session)).toEqual([])
  })

  it('works in development without marking invitations as belonging to an account', async () => {
    await seedUsers(db)
    await seedOrg(db)
    await seedInvitation(db, credentials.email)
    const auth = loadAuth({ dev: true })

    const response = await post(auth, '/sign-up/email', credentials)

    expect(response.status).toBe(200)
    const [invitation] = await db.select().from(invitations)
    // The inviter must not learn that this address has an account.
    expect(invitation.inviteeUserId).toBeNull()
  })

  it('never logs the bound parameters of a failed query', async () => {
    const auth = loadAuth({ dev: true })
    await db.execute(
      `ALTER TABLE account ADD CONSTRAINT refuse_accounts CHECK (false)`
    )

    const response = await post(auth, '/sign-up/email', credentials)
    await db.execute(`ALTER TABLE account DROP CONSTRAINT refuse_accounts`)

    expect(response.status).toBeGreaterThanOrEqual(400)
    const logged = jest.mocked(console.error).mock.calls.flat().join('\n')
    expect(logged).toContain('Failed query')
    expect(logged).toContain('refuse_accounts')
    expect(logged).not.toContain('params:')
    expect(logged).not.toContain(credentials.email)
  })
})

describe('Sign in with Apple', () => {
  it('stores the name Apple supplied and sets the account up', async () => {
    await seedUsers(db)
    await seedOrg(db)
    await seedInvitation(db, 'olena@test.com')
    const auth = loadAuth({ dev: false })

    const response = await signInWithApple(auth, 'olena@test.com')

    expect(response.status).toBe(200)
    const created = await findUser('olena@test.com')
    expect(created?.name).toBe('Olena Koval')
    const [invitation] = await db.select().from(invitations)
    // The inviter must not learn that this address has an account.
    expect(invitation.inviteeUserId).toBeNull()
    const owned = await db
      .select()
      .from(organizations)
      .where(eq(organizations.adminUserId, created!.id))
    expect(owned.map(org => org.name)).toEqual(['Default'])
  })

  it('does not link to an existing account whose email was never verified', async () => {
    const squatter = loadAuth({ dev: true })
    await post(squatter, '/sign-up/email', credentials)
    const auth = loadAuth({ dev: false })

    const response = await signInWithApple(auth, credentials.email)

    expect(response.status).toBe(401)
    // `describeAuthError` in the app compares both.
    expect(await response.json()).toMatchObject({
      code: 'OAUTH_LINK_ERROR',
      message: 'account not linked'
    })
    const accounts = await db.select().from(account)
    expect(accounts.map(row => row.providerId)).toEqual(['credential'])
  })

  it('finishes setting the account up on the next sign-in when the first one failed', async () => {
    const auth = loadAuth({ dev: false })
    await db.execute(
      `ALTER TABLE organizations ADD CONSTRAINT refuse_orgs CHECK (false)`
    )
    const failed = await signInWithApple(auth, 'olena@test.com')
    await db.execute(`ALTER TABLE organizations DROP CONSTRAINT refuse_orgs`)
    expect(failed.status).toBe(500)
    expect(await db.select().from(session)).toEqual([])

    const retried = await signInWithApple(auth, 'olena@test.com')

    expect(retried.status).toBe(200)
    expect(await db.select().from(organizations)).toHaveLength(1)
  })

  it('never logs the email of a user it could not save', async () => {
    const auth = loadAuth({ dev: false })
    await db.execute(
      `ALTER TABLE "user" ADD CONSTRAINT refuse_users CHECK (false)`
    )

    const response = await signInWithApple(auth, 'olena@test.com')
    await db.execute(`ALTER TABLE "user" DROP CONSTRAINT refuse_users`)

    expect(response.status).toBeGreaterThanOrEqual(400)
    const logged = jest.mocked(console.error).mock.calls.flat().join('\n')
    expect(logged).toContain('refuse_users')
    expect(logged).not.toContain('olena@test.com')
  })

  it('creates no second organization when a new user signs in again', async () => {
    const auth = loadAuth({ dev: false })

    for (let attempt = 0; attempt < 2; attempt++)
      expect((await signInWithApple(auth, 'olena@test.com')).status).toBe(200)

    expect(await db.select().from(organizations)).toHaveLength(1)
  })

  it('creates no organization for a new user who already joined one', async () => {
    await seedUsers(db)
    await seedOrg(db)
    const auth = loadAuth({ dev: false })
    await signInWithApple(auth, 'olena@test.com')
    const { id: userId } = (await findUser('olena@test.com'))!
    await db.delete(organizations).where(eq(organizations.adminUserId, userId))
    await db
      .insert(organizationMembers)
      .values({ organizationId: IDS.org, userId })

    const response = await signInWithApple(auth, 'olena@test.com')

    expect(response.status).toBe(200)
    expect(await db.select().from(organizations)).toMatchObject([
      { id: IDS.org }
    ])
  })

  it('does not recreate a default organization that an established user deleted', async () => {
    await seedUsers(db)
    const auth = loadAuth({ dev: false })

    const response = await signInWithApple(auth, 'admin@test.com')

    expect(response.status).toBe(200)
    expect((await db.select().from(session))[0].userId).toBe(IDS.admin)
    expect(await db.select().from(organizations)).toEqual([])
  })
})

describe('abuse protection', () => {
  it('does not serve the Expo authorization redirect', async () => {
    const auth = loadAuth({ dev: false })

    const response = await auth.handleAuthRequest(
      new Request(
        'https://svitlo.test/api/auth/expo-authorization-proxy?oauthState=x&authorizationURL=https://evil.example/'
      )
    )

    expect(response.status).toBe(404)
    expect(response.headers.get('location')).toBeNull()
  })

  it('trusts local development origins only in development', () => {
    const trusted = (dev: boolean) =>
      loadAuth({ dev }).auth.options.trustedOrigins

    expect(trusted(true)).toContain('http://localhost:8081')
    expect(trusted(false)).toEqual([
      'https://appleid.apple.com',
      'https://svitlo.test',
      'svitlo://',
      'svitlo://*'
    ])
  })

  it('limits sign-in attempts per real client address, across instances', async () => {
    const attempt = (auth: Auth, forwardedFor: string) =>
      post(
        auth,
        '/sign-in/social',
        { provider: 'apple', idToken: { token: 'not-a-token' } },
        { 'x-real-ip': '203.0.113.7', 'x-forwarded-for': forwardedFor }
      )

    const statuses: number[] = []
    for (const forwardedFor of ['1.1.1.1', '2.2.2.2', '3.3.3.3', '4.4.4.4']) {
      const auth = loadAuth({ dev: false })
      statuses.push((await attempt(auth, forwardedFor)).status)
    }

    expect(statuses).toEqual([401, 401, 401, 429])
  })

  it('stores one counter for all made-up paths of a caller', async () => {
    const auth = loadAuth({ dev: false })
    for (const path of ['/a1', '/a2', '/sign-in/a3'])
      await post(auth, path, {}, { 'x-real-ip': '203.0.113.9' })

    const rows = await db.select().from(rateLimits)
    expect(rows).toEqual([
      expect.objectContaining({ key: 'auth:203.0.113.9|other', count: 3 })
    ])
  })

  it('does not count session checks or let other requests use up the sign-in limit', async () => {
    const auth = loadAuth({ dev: false })
    const headers = { 'x-real-ip': '203.0.113.10' }

    await auth.handleAuthRequest(
      new Request('https://svitlo.test/api/auth/get-session', { headers })
    )
    expect(await db.select().from(rateLimits)).toEqual([])

    await post(auth, '/a1', {}, headers)
    await post(auth, '/sign-in/social', { provider: 'apple' }, headers)
    const rows = await db.select({ key: rateLimits.key }).from(rateLimits)
    expect(rows.map(row => row.key).sort()).toEqual([
      'auth:203.0.113.10|/sign-in/social',
      'auth:203.0.113.10|other'
    ])
  })
})
