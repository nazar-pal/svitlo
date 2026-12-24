import { rpcClient } from '@/data/client/rpc-client'

import { getAppIdentifier } from '../../../app.config'

import { requestAppleCredential } from './apple-native-sign-in'
import { authClient } from './auth-client'
import { callAuth } from './call-auth'

/**
 * Deletes the account on the server. Apple requires the app to revoke its
 * Sign in with Apple authorization at the same time, which takes a fresh
 * authorization code, so Apple users confirm with Apple once more.
 */
export async function requestAccountDeletion(): Promise<
  'deleted' | 'canceled' | 'failed'
> {
  const accounts = await callAuth(() => authClient.listAccounts())
  if (!accounts.ok) return 'failed'

  let authorizationCode: string | null = null
  if (accounts.data.some(account => account.providerId === 'apple')) {
    const result = await requestAppleCredential()
    if (result.status === 'canceled') return 'canceled'
    // An Apple outage must not keep someone from deleting their account.
    if (result.status === 'authorized')
      authorizationCode = result.credential.authorizationCode
  }

  try {
    await rpcClient.user.deleteAccount({
      apple: authorizationCode
        ? { authorizationCode, clientId: getAppIdentifier() }
        : undefined
    })
    return 'deleted'
  } catch (error) {
    console.error('[account] deletion failed', error)
    return (await isSessionGone()) ? 'deleted' : 'failed'
  }
}

/** The account may be deleted although the answer got lost on the way. */
async function isSessionGone(): Promise<boolean> {
  try {
    const { data, error } = await authClient.getSession({
      query: { disableCookieCache: true }
    })
    return data === null && error === null
  } catch {
    return false
  }
}
