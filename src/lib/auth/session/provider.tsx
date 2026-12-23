import { reloadAppAsync } from 'expo'
import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef
} from 'react'

import { confirmDestructive } from '@/lib/alerts'
import { notifyWarning } from '@/lib/haptics'
import { t } from '@/lib/i18n'
import { powersync } from '@/lib/powersync/database'

import type { LocalIdentity } from '../offline-identity'
import { useSessionRuntime } from '../session-runtime'
import { deleteDatabaseFile, disconnectAndSignOut } from '../sign-out'
import { withTimeout } from '../with-timeout'

import {
  derivePhase,
  initialInternalState,
  ownSession,
  reduce
} from './reducer'
import { defaultIdentityStorage, type IdentityStorage } from './storage'
import type { AuthSession, AuthStatus } from './types'

const FIRST_RETRY_DELAY_MS = 5_000
const MAX_RETRY_DELAY_MS = 60_000
const SESSION_RESTORE_TIMEOUT_MS = 5_000
const PENDING_COUNT_TIMEOUT_MS = 2_000

const AuthSessionContext = createContext<AuthSession | null>(null)

interface AuthSessionProviderProps {
  storage?: IdentityStorage
  children: React.ReactNode
}

function confirmDestructiveSignOut(
  count: number | 'unknown',
  status: AuthStatus
): Promise<boolean> {
  // Waiting syncs the changes only while the session is good.
  const advice =
    status === 'expired' ? t('signOut.signInFirst') : t('signOut.syncFirst')
  const message =
    count === 'unknown'
      ? t('signOut.unknownChangesDesc')
      : `${t('signOut.unsyncedDesc', { count })} ${advice}`
  return new Promise(resolve => {
    confirmDestructive(t('signOut.unsyncedChanges'), message, {
      confirmLabel: t('signOut.signOutAnyway'),
      onConfirm: () => resolve(true),
      onCancel: () => resolve(false)
    })
  })
}

// PowerSync queries wait for the database to open, which may never happen on
// the screens that offer sign-out as the way out.
async function countPendingChanges(): Promise<number | 'unknown'> {
  try {
    const { count } = await withTimeout(
      powersync.getUploadQueueStats(),
      PENDING_COUNT_TIMEOUT_MS
    )
    return count
  } catch (error) {
    console.warn('[auth] could not count unsynced changes', error)
    return 'unknown'
  }
}

export function AuthSessionProvider({
  storage = defaultIdentityStorage,
  children
}: AuthSessionProviderProps) {
  const runtime = useSessionRuntime()
  const { data: session, isPending } = runtime.useSession()

  const [state, dispatch] = useReducer(reduce, initialInternalState)

  // The account the local database belongs to. Undefined until secure storage
  // has answered: a failed read does not mean that there is no owner.
  const ownerRef = useRef<LocalIdentity | null | undefined>(undefined)
  // Bumped by sign-out so that a revalidation started before it is ignored.
  const epochRef = useRef(0)
  const discardInFlightRef = useRef<Promise<void> | null>(null)
  const revalidationInFlightRef = useRef(false)
  const rerunRequestedRef = useRef(false)
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const retryDelayRef = useRef(FIRST_RETRY_DELAY_MS)

  // Mount-time identity read. Reducer actions are serialized and
  // IDENTITY_LOADED is a no-op once identityBootstrapped is true, so a
  // late-resolving SecureStore read cannot clobber an earlier REVALIDATED
  // or CLEARED dispatch.
  useEffect(() => {
    let cancelled = false
    storage
      .read()
      .then(identity => {
        if (cancelled) return
        if (ownerRef.current === undefined) ownerRef.current = identity
        dispatch({ type: 'IDENTITY_LOADED', identity })
      })
      .catch(error => {
        console.warn('[auth] could not read the stored identity', error)
        if (!cancelled) dispatch({ type: 'IDENTITY_LOADED', identity: null })
      })
    return () => {
      cancelled = true
    }
  }, [storage])

  // Better Auth reports a pending session until its first request settles, even
  // when nobody is signed in. Do not hold the splash screen for that.
  useEffect(() => {
    const stopWaiting = () => dispatch({ type: 'REVALIDATED_NOOP' })
    const timer = setTimeout(stopWaiting, SESSION_RESTORE_TIMEOUT_MS)
    runtime
      .hasStoredSession()
      .then(hasSession => {
        if (!hasSession) stopWaiting()
      })
      .catch(stopWaiting)
    return () => clearTimeout(timer)
  }, [runtime])

  // Mirror Better Auth's session snapshot into the reducer so derivePhase
  // sees the same state that drove the revalidation effect. Better Auth drops
  // the session before it sends the sign-out request, but the screen must not
  // change until CLEARED.
  useEffect(() => {
    if (discardInFlightRef.current) return
    dispatch({ type: 'SESSION_SNAPSHOT', session, isPending })
  }, [session, isPending])

  const revalidateRef = useRef<() => Promise<void>>(async () => {})
  useEffect(() => {
    async function revalidate() {
      if (isPending || discardInFlightRef.current) return
      if (revalidationInFlightRef.current) {
        rerunRequestedRef.current = true
        return
      }
      revalidationInFlightRef.current = true
      const epoch = epochRef.current
      const signedOutSince = () => epoch !== epochRef.current

      async function adoptSession(userId: string) {
        const owner =
          ownerRef.current === undefined
            ? await storage.read()
            : ownerRef.current
        // A different account must never take over this device's local data and
        // upload queue. Only signing out releases them.
        if (owner && owner.userId !== userId) {
          if (!signedOutSince())
            dispatch({ type: 'REVALIDATED_EXPIRED', identity: owner })
          return
        }
        // Better Auth can deliver a late session response after sign-out has
        // already removed the cookie.
        if (!owner && !(await runtime.hasStoredSession())) {
          dispatch({ type: 'REVALIDATED_NOOP' })
          return
        }
        if (signedOutSince()) return
        const identity = owner ?? (await storage.write(userId))
        ownerRef.current = identity
        dispatch({ type: 'REVALIDATED_VALID', identity })
      }

      async function checkSession() {
        if (session?.user.id) return adoptSession(session.user.id)
        if (!(await runtime.isOnline())) {
          dispatch({ type: 'REVALIDATED_NOOP' })
          return
        }
        const { data, error } = await runtime.getSession()
        if (data?.user?.id) return adoptSession(data.user.id)
        if (error) throw error
        // A sign-out or a requested rerun supersedes this answer.
        if (signedOutSince() || rerunRequestedRef.current) return
        dispatch({ type: 'REVALIDATED_EXPIRED' })
      }

      try {
        await checkSession()
        retryDelayRef.current = FIRST_RETRY_DELAY_MS
      } catch (error) {
        // Not an answer about the session, so leave the status alone.
        console.warn('[auth] could not check the session, will retry', error)
        dispatch({ type: 'REVALIDATED_NOOP' })
        scheduleRetry()
      } finally {
        revalidationInFlightRef.current = false
        if (rerunRequestedRef.current) {
          rerunRequestedRef.current = false
          void revalidateRef.current()
        }
      }
    }

    function scheduleRetry() {
      if (retryTimerRef.current) return
      retryTimerRef.current = setTimeout(() => {
        retryTimerRef.current = null
        void revalidateRef.current()
      }, retryDelayRef.current)
      retryDelayRef.current = Math.min(
        retryDelayRef.current * 2,
        MAX_RETRY_DELAY_MS
      )
    }

    revalidateRef.current = revalidate
    void revalidate()
  }, [session, isPending, runtime, storage])

  useEffect(() => {
    const unsubscribeForeground = runtime.onForeground(() => {
      void revalidateRef.current()
    })
    const unsubscribeConnectivity = runtime.onConnectivityChange(online => {
      if (online) void revalidateRef.current()
    })
    return () => {
      unsubscribeForeground()
      unsubscribeConnectivity()
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current)
    }
  }, [runtime])

  const api = useMemo<AuthSession>(() => {
    async function discard() {
      epochRef.current += 1
      const { databaseCleared } = await disconnectAndSignOut()
      await storage
        .clear()
        .catch(error =>
          console.error('[auth] could not clear the stored identity', error)
        )
      ownerRef.current = null
      dispatch({ type: 'CLEARED' })
      if (databaseCleared) return
      deleteDatabaseFile()
      await reloadAppAsync('Local database reset')
    }

    function discardLocalAccount() {
      discardInFlightRef.current ??= discard().finally(() => {
        discardInFlightRef.current = null
      })
      return discardInFlightRef.current
    }

    return {
      phase: derivePhase(state),
      identity: state.identity,
      session: ownSession(state),
      status: state.status,
      markExpired: () => dispatch({ type: 'MARK_EXPIRED' }),
      signOut: async () => {
        const count = await countPendingChanges()
        if (count === 0) notifyWarning()
        else {
          const confirmed = await confirmDestructiveSignOut(count, state.status)
          if (!confirmed) return
        }
        await discardLocalAccount()
      },
      discardLocalAccount
    }
  }, [state, storage])

  return (
    <AuthSessionContext.Provider value={api}>
      {children}
    </AuthSessionContext.Provider>
  )
}

export function useAuthSession(): AuthSession {
  const ctx = useContext(AuthSessionContext)
  if (!ctx)
    throw new Error('useAuthSession must be used inside AuthSessionProvider')
  return ctx
}
