import * as AppleAuthentication from 'expo-apple-authentication'

import { t } from '@/lib/i18n'

import { authClient } from './auth-client'
import { callAuth } from './call-auth'

type AppleSignInResult =
  | { status: 'signed-in'; userId: string }
  | { status: 'canceled' }
  | { status: 'failed'; message: string }

type AppleCredentialResult =
  | {
      status: 'authorized'
      credential: AppleAuthentication.AppleAuthenticationCredential
    }
  | { status: 'canceled' }
  | { status: 'failed' }

export async function requestAppleCredential(
  requestedScopes: AppleAuthentication.AppleAuthenticationScope[] = []
): Promise<AppleCredentialResult> {
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes
    })
    return { status: 'authorized', credential }
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      error.code === 'ERR_REQUEST_CANCELED'
    )
      return { status: 'canceled' }
    console.error('[auth] Apple authorization failed', error)
    return { status: 'failed' }
  }
}

export async function appleNativeSignIn(): Promise<AppleSignInResult> {
  const result = await requestAppleCredential([
    AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
    AppleAuthentication.AppleAuthenticationScope.EMAIL
  ])
  if (result.status === 'canceled') return result

  const token =
    result.status === 'authorized' ? result.credential.identityToken : null
  if (result.status === 'failed' || !token)
    return { status: 'failed', message: t('auth.appleSignInFailed') }

  const firstName = result.credential.fullName?.givenName ?? undefined
  const lastName = result.credential.fullName?.familyName ?? undefined

  // Apple supplies the name only the first time a user authorizes the app, so
  // it travels with the sign-in request instead of in one that can get lost.
  const signIn = await callAuth(() =>
    authClient.signIn.social({
      provider: 'apple',
      idToken: { token, user: { name: { firstName, lastName } } }
    })
  )
  if (!signIn.ok) return { status: 'failed', message: signIn.message }
  if (!('user' in signIn.data) || !signIn.data.user)
    return { status: 'failed', message: t('auth.appleSignInFailed') }

  const { user } = signIn.data
  const name = [firstName, lastName].filter(Boolean).join(' ')
  // The server ignores the name for a user who already exists. If saving it
  // fails, the complete-name screen asks for it.
  if (name && !user.name.trim())
    await callAuth(() => authClient.updateUser({ name }))

  return { status: 'signed-in', userId: user.id }
}
