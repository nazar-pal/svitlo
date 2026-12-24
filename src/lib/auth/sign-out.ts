import { open } from '@op-engineering/op-sqlite'

import { abortSyncRequests } from '@/lib/powersync/connector'
import { powersync } from '@/lib/powersync/database'

import { authClient } from './auth-client'
import { withTimeout } from './with-timeout'

const DATABASE_TIMEOUT_MS = 10_000
const SERVER_TIMEOUT_MS = 5_000

interface SignOutResult {
  /** False when the database could not be opened or did not answer. */
  databaseCleared: boolean
}

/**
 * Signs out on this device whatever state the network and the local database
 * are in: each step has a time limit and a failure never stops the next one.
 *
 * PowerSync goes first because the SDK holds a token and would keep calling the
 * server with a revoked session.
 */
export async function disconnectAndSignOut(): Promise<SignOutResult> {
  let databaseCleared = true
  try {
    abortSyncRequests()
    await withTimeout(powersync.disconnectAndClear(), DATABASE_TIMEOUT_MS)
  } catch (error) {
    console.error('[sign-out] could not clear the local database', error)
    databaseCleared = false
  }
  await signOutFromServer()
  return { databaseCleared }
}

/**
 * Better Auth removes the stored cookie before it sends the request, so the
 * device is signed out even when the server never hears about it. That server
 * session then simply expires.
 *
 * The request is aborted, not just abandoned: a late response would make Better
 * Auth clear the cookie of whoever has signed in since.
 */
export async function signOutFromServer() {
  try {
    await withTimeout(
      authClient.signOut({
        fetchOptions: { signal: AbortSignal.timeout(SERVER_TIMEOUT_MS) }
      }),
      SERVER_TIMEOUT_MS
    )
  } catch (error) {
    console.warn('[sign-out] could not revoke the server session', error)
  }
}

/**
 * Last resort for a database PowerSync cannot open. PowerSync opens its file
 * once per app start, so the app has to be restarted afterwards.
 */
export function deleteDatabaseFile() {
  try {
    open({ name: powersync.database.name }).delete()
  } catch (error) {
    console.error('[sign-out] could not delete the local database', error)
  }
}
