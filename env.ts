import { createEnv } from '@t3-oss/env-core'
import { z } from 'zod'

function loadEnvFileIfPresent(path: string) {
  try {
    process.loadEnvFile?.(path)
  } catch (error) {
    if (
      !(error instanceof Error) ||
      !('code' in error) ||
      error.code !== 'ENOENT'
    ) {
      throw error
    }
  }
}

loadEnvFileIfPresent('.env.local')
loadEnvFileIfPresent('.env')

const serverSchema = {
  DATABASE_URL: z.string().trim().min(1),
  BETTER_AUTH_SECRET: z.string().trim().min(1),
  BETTER_AUTH_URL: z.string().trim().min(1).optional(),
  POWERSYNC_URL: z.url(),
  POWERSYNC_PRIVATE_KEY: z.string().trim().min(32),
  // Everything below is optional: a missing value turns off only its own
  // feature. Sign-in and sync import this module, so it must not throw for them.
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().trim().min(1).optional(),
  AI_ALLOW_PAID_CALLS: z.enum(['true', 'false']).optional(),
  AI_STUB_URL: z.url().optional(),
  RESEND_API_KEY: z.string().trim().min(1).optional(),
  RESEND_WAITLIST_SEGMENT_ID: z.string().trim().min(1).optional(),
  APPLE_TEAM_ID: z.string().trim().min(1).optional(),
  APPLE_KEY_ID: z.string().trim().min(1).optional(),
  APPLE_PRIVATE_KEY: z.string().trim().min(1).optional()
}

const clientSchema = {
  EXPO_PUBLIC_API_URL: z.string().trim().min(1).optional(),
  EXPO_PUBLIC_APP_VARIANT: z
    .enum(['development', 'preview', 'production'])
    .optional(),
  EXPO_PUBLIC_HIDE_LOGBOX: z.enum(['true', 'false']).optional()
}

export const env = createEnv({
  clientPrefix: 'EXPO_PUBLIC_',
  server: serverSchema,
  client: clientSchema,
  runtimeEnvStrict: {
    DATABASE_URL: process.env.DATABASE_URL,
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
    POWERSYNC_URL: process.env.POWERSYNC_URL,
    POWERSYNC_PRIVATE_KEY: process.env.POWERSYNC_PRIVATE_KEY,
    GOOGLE_GENERATIVE_AI_API_KEY: process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    AI_ALLOW_PAID_CALLS: process.env.AI_ALLOW_PAID_CALLS,
    AI_STUB_URL: process.env.AI_STUB_URL,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    RESEND_WAITLIST_SEGMENT_ID: process.env.RESEND_WAITLIST_SEGMENT_ID,
    APPLE_TEAM_ID: process.env.APPLE_TEAM_ID,
    APPLE_KEY_ID: process.env.APPLE_KEY_ID,
    APPLE_PRIVATE_KEY: process.env.APPLE_PRIVATE_KEY,
    EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
    EXPO_PUBLIC_APP_VARIANT: process.env.EXPO_PUBLIC_APP_VARIANT,
    EXPO_PUBLIC_HIDE_LOGBOX: process.env.EXPO_PUBLIC_HIDE_LOGBOX
  },
  emptyStringAsUndefined: true
})
