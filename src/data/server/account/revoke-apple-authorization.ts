import { importPKCS8, SignJWT } from 'jose'
import { z } from 'zod'

import { env } from '@/env'

import { APPLE_CLIENT_IDS } from './apple-client-ids'

const APPLE_ISSUER = 'https://appleid.apple.com'
const REQUEST_TIMEOUT_MS = 5000

const tokenResponseSchema = z.object({ refresh_token: z.string() })

interface AppleAuthorization {
  authorizationCode: string
  clientId: string
}

/**
 * Removes the app from the user's "Sign in with Apple" list. Sign-in stores
 * only Apple's ID token, which cannot be revoked, so the client sends a fresh
 * authorization code, which is exchanged for a token that can be.
 *
 * Resolves to false when the server has no Apple key configured.
 */
export async function revokeAppleAuthorization({
  authorizationCode,
  clientId
}: AppleAuthorization): Promise<boolean> {
  const { APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY } = env
  if (!APPLE_TEAM_ID || !APPLE_KEY_ID || !APPLE_PRIVATE_KEY) return false

  if (!APPLE_CLIENT_IDS.some(id => id === clientId))
    throw new Error('Unknown Apple client id')

  const privateKey = await importPKCS8(
    APPLE_PRIVATE_KEY.replaceAll('\\n', '\n'),
    'ES256'
  )
  const clientSecret = await new SignJWT()
    .setProtectedHeader({ alg: 'ES256', kid: APPLE_KEY_ID })
    .setIssuer(APPLE_TEAM_ID)
    .setSubject(clientId)
    .setAudience(APPLE_ISSUER)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(privateKey)

  const credentials = { client_id: clientId, client_secret: clientSecret }
  const tokenResponse = await postForm('/auth/token', {
    ...credentials,
    grant_type: 'authorization_code',
    code: authorizationCode
  })
  const { refresh_token } = tokenResponseSchema.parse(
    await tokenResponse.json()
  )
  await postForm('/auth/revoke', {
    ...credentials,
    token: refresh_token,
    token_type_hint: 'refresh_token'
  })
  return true
}

async function postForm(path: string, fields: Record<string, string>) {
  const response = await fetch(`${APPLE_ISSUER}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields).toString(),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  })
  if (!response.ok) throw new Error(`Apple ${path} returned ${response.status}`)
  return response
}
