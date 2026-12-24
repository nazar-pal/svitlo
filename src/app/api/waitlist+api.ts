import { Resend } from 'resend'
import { z } from 'zod'

import { db } from '@/data/server'
import { callerNetwork } from '@/data/server/caller-address'
import { describeServerError } from '@/data/server/describe-server-error'
import { consumeRateLimit } from '@/data/server/rate-limit'
import { env } from '@/env'

const schema = z.object({
  email: z.email().max(254),
  locale: z.enum(['en', 'uk']).optional()
})

const MINUTE_MS = 60_000
const DAY_MS = 24 * 60 * MINUTE_MS

// The shared daily cap protects the Resend quota from a caller with many
// addresses. It comes last, so that a blocked caller cannot use it up.
async function isAllowed(ip: string) {
  const caller = callerNetwork(ip)
  const limits = [
    { key: `waitlist:minute:${caller}`, limit: 5, windowMs: MINUTE_MS },
    { key: `waitlist:day:${caller}`, limit: 20, windowMs: DAY_MS },
    { key: 'waitlist:all', limit: 500, windowMs: DAY_MS }
  ]
  for (const limit of limits)
    if (!(await consumeRateLimit(db, limit))) return false
  return true
}

export async function POST(req: Request) {
  const { RESEND_API_KEY, RESEND_WAITLIST_SEGMENT_ID } = env
  if (!RESEND_API_KEY || !RESEND_WAITLIST_SEGMENT_ID)
    return Response.json({ error: 'Waitlist is unavailable' }, { status: 503 })

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: 'Invalid request' }, { status: 400 })
  }

  const parsed = schema.safeParse(body)

  if (!parsed.success)
    return Response.json({ error: 'Invalid email' }, { status: 400 })

  try {
    // Set by EAS Hosting. Callers that arrive without it share one bucket.
    if (!(await isAllowed(req.headers.get('x-real-ip') ?? 'unknown')))
      return Response.json({ error: 'Too many requests' }, { status: 429 })
  } catch (error) {
    // Left uncaught, the host would record the caller's address with the error.
    console.error(
      '[waitlist] rate limit check failed:',
      describeServerError(error)
    )
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }

  const { email, locale } = parsed.data
  const resend = new Resend(RESEND_API_KEY)

  const createPayload = {
    email,
    unsubscribed: false,
    segments: [{ id: RESEND_WAITLIST_SEGMENT_ID }]
  }

  let { error } = await resend.contacts.create({
    ...createPayload,
    properties: locale ? { locale } : undefined
  })

  // Retry without properties if they don't exist in Resend yet
  if (error?.statusCode === 422)
    ({ error } = await resend.contacts.create(createPayload))

  if (error && error.statusCode !== 409)
    return Response.json({ error: 'Internal server error' }, { status: 500 })

  return Response.json({ ok: true })
}
