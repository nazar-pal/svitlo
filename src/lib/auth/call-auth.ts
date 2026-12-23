import { t } from '@/lib/i18n'

interface AuthServerError {
  code?: string
  message?: string
  status: number
}

interface AuthResponse<T> {
  data: T | null
  error: AuthServerError | null
}

type AuthCallResult<T> =
  | { ok: true; data: T }
  | {
      ok: false
      /** Translated, ready to show. */
      message: string
      /** English text from the server, only fit for development screens. */
      serverMessage?: string
    }

/**
 * Runs a Better Auth client call. The client reports server errors in `error`
 * but rejects when the server cannot be reached; this covers both.
 */
export async function callAuth<T>(
  request: () => Promise<AuthResponse<T>>
): Promise<AuthCallResult<T>> {
  try {
    const { data, error } = await request()
    // Better Auth answers some failures with a redirect to an HTML page, which
    // the client follows and returns as a string.
    if (typeof data === 'object' && data !== null) return { ok: true, data }
    console.warn('[auth] request refused', error)
    return {
      ok: false,
      message: describeAuthError(error),
      serverMessage: error?.message
    }
  } catch (error) {
    console.warn('[auth] request failed', error)
    return { ok: false, message: t('auth.networkError') }
  }
}

function describeAuthError(error: AuthServerError | null) {
  // Failed database writes share this code, so only the message tells them apart.
  if (
    error?.code === 'OAUTH_LINK_ERROR' &&
    error.message === 'account not linked'
  )
    return t('auth.accountNotLinked')
  if (error?.status === 429) return t('auth.tooManyAttempts')
  return t('auth.somethingWentWrong')
}
