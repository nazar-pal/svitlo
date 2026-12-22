import { db } from '@/data/server'
import * as schema from '@/data/server/db-schema'
import { APPLE_CLIENT_IDS } from '@/data/server/account/apple-client-ids'
import { provisionAccount } from '@/data/server/account/provision-account'
import { describeServerError } from '@/data/server/describe-server-error'
import { consumeRateLimit } from '@/data/server/rate-limit'
import { env } from '@/env'
import { DEFAULT_LOCAL_API_URL } from '@/lib/config/const'
import { expo } from '@better-auth/expo'
import { type DynamicBaseURLConfig, betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { APP_SCHEME } from '../../../app.config'

function getAuthBaseUrl(): string | DynamicBaseURLConfig {
  if (env.BETTER_AUTH_URL) return env.BETTER_AUTH_URL

  if (__DEV__) {
    return {
      allowedHosts: [
        'localhost:8081',
        '127.0.0.1:8081',
        '*.local:8081',
        '192.168.*:8081',
        '10.*:8081',
        '172.16.*:8081'
      ],
      fallback: DEFAULT_LOCAL_API_URL,
      protocol: 'http'
    }
  }

  throw new Error(
    'BETTER_AUTH_URL is required for preview and production builds.'
  )
}

// Better Auth counts per address and requested path before it knows whether the
// path exists, so made-up paths have to share one row.
const SEPARATELY_LIMITED_PATHS = [
  '/sign-in/social',
  '/sign-in/email',
  '/sign-up/email'
]

function rateLimitKey(addressAndPath: string): string {
  const [address, path] = addressAndPath.split('|')
  return `auth:${address}|${SEPARATELY_LIMITED_PATHS.includes(path) ? path : 'other'}`
}

const authBaseUrl = getAuthBaseUrl()

export const auth = betterAuth({
  appName: 'Svitlo',
  baseURL: authBaseUrl,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema
  }),
  trustedOrigins: getTrustedOrigins(authBaseUrl),
  session: {
    expiresIn: 60 * 60 * 24 * 90, // 90 days — offline-first needs generous session lifetime
    updateAge: 60 * 60 * 24, // refresh daily when online
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5
    },
    deferSessionRefresh: true
  },
  // The app only uses Sign in with Apple's native ID token flow, never the
  // browser redirect this endpoint serves.
  disabledPaths: ['/expo-authorization-proxy'],
  rateLimit: {
    // The default depends on NODE_ENV, which the hosted worker may not set.
    enabled: !__DEV__,
    // API routes run on isolates that share no memory, so count in Postgres.
    customStorage: {
      async consume(key, { window, max }) {
        const allowed = await consumeRateLimit(db, {
          key: rateLimitKey(key),
          limit: max,
          windowMs: window * 1000
        })
        return { allowed, retryAfter: allowed ? null : window }
      }
    },
    customRules: { '/get-session': false }
  },
  advanced: {
    // EAS Hosting sets X-Real-IP itself; X-Forwarded-For can come from the caller.
    ipAddress: { ipAddressHeaders: ['x-real-ip'] }
  },
  logger: {
    log(level, message, ...details) {
      console[level](
        '[auth]',
        ...[message, ...details].map(describeServerError)
      )
    }
  },
  // Otherwise the router prints the raw error, query parameters included.
  // `handleAuthRequest` logs it instead.
  onAPIError: { throw: true },
  emailAndPassword: {
    // Emails are never verified, so password accounts are for local work only.
    enabled: __DEV__,
    autoSignIn: true,
    minPasswordLength: 8,
    maxPasswordLength: 128
  },
  account: {
    skipStateCookieCheck: true
  },
  socialProviders: {
    apple: {
      clientId: APPLE_CLIENT_IDS[0],
      audience: [...APPLE_CLIENT_IDS]
    }
  },
  databaseHooks: {
    session: {
      create: {
        // On sign-in rather than on user creation: neon-http has no interactive
        // transactions, so a failed sign-up can leave a user row behind, and the
        // next sign-in has to finish the job.
        before: async ({ userId }) => {
          await provisionAccount(db, userId)
        }
      }
    }
  },
  plugins: [expo()]
})

export async function handleAuthRequest(request: Request): Promise<Response> {
  try {
    return await auth.handler(request)
  } catch (error) {
    console.error('[auth] request failed:', describeServerError(error))
    return Response.json({ message: 'Internal server error' }, { status: 500 })
  }
}

function getTrustedOrigins(baseUrl: string | DynamicBaseURLConfig) {
  const trustedOrigins = new Set<string>(['https://appleid.apple.com'])

  if (typeof baseUrl === 'string') {
    trustedOrigins.add(new URL(baseUrl).origin)
  }

  trustedOrigins.add(`${APP_SCHEME}://`)
  trustedOrigins.add(`${APP_SCHEME}://*`)

  if (__DEV__) {
    trustedOrigins.add('exp://')
    trustedOrigins.add('exp://**')
    trustedOrigins.add(DEFAULT_LOCAL_API_URL)
    trustedOrigins.add('http://127.0.0.1:8081')
  }

  return [...trustedOrigins]
}
