import type { Action, AuthPhase, InternalState } from './types'

export const initialInternalState: InternalState = {
  identity: null,
  identityBootstrapped: false,
  session: null,
  sessionPending: true,
  hasRevalidatedOnce: false,
  status: 'unknown'
}

export function reduce(state: InternalState, action: Action): InternalState {
  switch (action.type) {
    case 'IDENTITY_LOADED':
      // If a later revalidation (or sign-out) already settled identity, the
      // mount-time SecureStore read must not clobber it.
      if (state.identityBootstrapped) return state
      return {
        ...state,
        identity: action.identity,
        identityBootstrapped: true
      }
    case 'SESSION_SNAPSHOT':
      return {
        ...state,
        session: action.session,
        sessionPending: action.isPending
      }
    case 'REVALIDATED_VALID':
      return {
        ...state,
        identity: action.identity,
        identityBootstrapped: true,
        status: 'valid',
        hasRevalidatedOnce: true
      }
    case 'REVALIDATED_EXPIRED':
      return {
        ...state,
        identity: action.identity ?? state.identity,
        status: 'expired',
        hasRevalidatedOnce: true
      }
    case 'REVALIDATED_NOOP':
      return { ...state, hasRevalidatedOnce: true }
    case 'MARK_EXPIRED':
      return { ...state, status: 'expired' }
    case 'CLEARED':
      return {
        ...state,
        identity: null,
        identityBootstrapped: true,
        session: null,
        status: 'unknown'
      }
    default:
      throw new Error(
        `unhandled action: ${JSON.stringify(action satisfies never)}`
      )
  }
}

// 'loading' covers both the initial SecureStore read and the window where
// we have no stored identity but Better Auth is still resolving its cached
// session.
export function derivePhase(state: InternalState): AuthPhase {
  if (!state.identityBootstrapped) return 'loading'
  if (!state.identity && state.sessionPending && !state.hasRevalidatedOnce)
    return 'loading'
  if (state.identity === null) return 'anonymous'
  const session = ownSession(state)
  if (session && !session.user.name.trim()) return 'incomplete-profile'
  return 'authenticated'
}

// Re-authentication can briefly leave another account's session in Better
// Auth. The local data still belongs to `identity`, so the app ignores it.
export function ownSession({
  identity,
  session
}: Pick<InternalState, 'identity' | 'session'>) {
  return session && session.user.id === identity?.userId ? session : null
}
