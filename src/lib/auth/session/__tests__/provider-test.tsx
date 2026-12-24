import { act, renderHook, waitFor } from '@testing-library/react-native'
import React, { useSyncExternalStore } from 'react'

jest.mock('@/lib/powersync/database', () => ({
  powersync: {
    getUploadQueueStats: jest.fn(async () => ({ count: 0, size: null })),
    disconnectAndClear: jest.fn(async () => {})
  }
}))

jest.mock('../../sign-out', () => ({
  disconnectAndSignOut: jest.fn(async () => ({ databaseCleared: true })),
  deleteDatabaseFile: jest.fn()
}))

jest.mock('expo', () => ({
  ...jest.requireActual('expo'),
  reloadAppAsync: jest.fn(async () => {})
}))
jest.mock('@/lib/alerts', () => ({ confirmDestructive: jest.fn() }))
jest.mock('@/lib/haptics', () => ({ notifyWarning: jest.fn() }))

import { reloadAppAsync } from 'expo'

import { confirmDestructive } from '@/lib/alerts'
import { powersync } from '@/lib/powersync/database'

import type { LocalIdentity } from '../../offline-identity'
import type {
  BetterAuthSession,
  SessionFetchResult,
  SessionRuntime,
  SessionSnapshot
} from '../../session-runtime'
import { SessionRuntimeProvider } from '../../session-runtime'
import { deleteDatabaseFile, disconnectAndSignOut } from '../../sign-out'
import { AuthSessionProvider, useAuthSession } from '../provider'
import type { IdentityStorage } from '../storage'

const disconnectAndSignOutMock = jest.mocked(disconnectAndSignOut)
const confirmMock = jest.mocked(confirmDestructive)
const queueStatsMock = jest.mocked(powersync.getUploadQueueStats)

interface FakeRuntimeHandle {
  runtime: SessionRuntime
  setSession: (next: SessionSnapshot) => void
  emitConnectivity: (online: boolean) => void
  emitForeground: () => void
  getSession: jest.Mock<Promise<SessionFetchResult>, []>
  isOnline: jest.Mock<Promise<boolean>, []>
  hasStoredSession: jest.Mock<Promise<boolean>, []>
}

function createFakeRuntime(initial: SessionSnapshot): FakeRuntimeHandle {
  let snapshot = initial
  const snapshotListeners = new Set<() => void>()
  const connectivityListeners = new Set<(online: boolean) => void>()
  const foregroundListeners = new Set<() => void>()

  const subscribe = (listener: () => void) => {
    snapshotListeners.add(listener)
    return () => {
      snapshotListeners.delete(listener)
    }
  }
  const getSnapshot = () => snapshot

  const getSession = jest.fn<Promise<SessionFetchResult>, []>(() =>
    Promise.resolve({ data: null, error: null })
  )
  const isOnline = jest.fn<Promise<boolean>, []>(() => Promise.resolve(true))
  const hasStoredSession = jest.fn<Promise<boolean>, []>(() =>
    Promise.resolve(true)
  )

  const runtime: SessionRuntime = {
    useSession: () => useSyncExternalStore(subscribe, getSnapshot),
    getSession,
    isOnline,
    hasStoredSession,
    onConnectivityChange: listener => {
      connectivityListeners.add(listener)
      return () => {
        connectivityListeners.delete(listener)
      }
    },
    onForeground: listener => {
      foregroundListeners.add(listener)
      return () => {
        foregroundListeners.delete(listener)
      }
    }
  }

  return {
    runtime,
    getSession,
    isOnline,
    hasStoredSession,
    setSession: next => {
      snapshot = next
      snapshotListeners.forEach(fn => fn())
    },
    emitConnectivity: online => {
      connectivityListeners.forEach(fn => fn(online))
    },
    emitForeground: () => {
      foregroundListeners.forEach(fn => fn())
    }
  }
}

interface FakeStorageHandle {
  storage: IdentityStorage
  setSeed: (identity: LocalIdentity | null) => void
  writeMock: jest.Mock<Promise<LocalIdentity>, [string]>
  readMock: jest.Mock<Promise<LocalIdentity | null>, []>
  clearMock: jest.Mock<Promise<void>, []>
}

function createFakeStorage(
  initial: LocalIdentity | null = null
): FakeStorageHandle {
  let seed: LocalIdentity | null = initial
  const readMock = jest.fn<Promise<LocalIdentity | null>, []>(async () => seed)
  const writeMock = jest.fn<Promise<LocalIdentity>, [string]>(
    async (userId: string) => {
      seed = { version: 1, userId }
      return seed
    }
  )
  const clearMock = jest.fn<Promise<void>, []>(async () => {
    seed = null
  })
  return {
    storage: {
      read: () => readMock(),
      write: (userId: string) => writeMock(userId),
      clear: () => clearMock()
    },
    setSeed: value => {
      seed = value
    },
    readMock,
    writeMock,
    clearMock
  }
}

type HarnessSession = SessionSnapshot['data']

const validSession = (id: string, name: string = 'Alice'): HarnessSession =>
  ({ user: { id, name } }) as unknown as BetterAuthSession

function makeWrapper(
  runtime: SessionRuntime,
  storage: IdentityStorage
): React.FC<{ children: React.ReactNode }> {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <SessionRuntimeProvider runtime={runtime}>
        <AuthSessionProvider storage={storage}>{children}</AuthSessionProvider>
      </SessionRuntimeProvider>
    )
  }
}

async function renderSignedIn() {
  const fake = createFakeRuntime({
    data: validSession('user-1'),
    isPending: false
  })
  const storage = createFakeStorage({ version: 1, userId: 'user-1' })
  const { result } = await renderHook(() => useAuthSession(), {
    wrapper: makeWrapper(fake.runtime, storage.storage)
  })
  await waitFor(() => expect(result.current.status).toBe('valid'))
  return { result, fake, storage }
}

beforeEach(() => {
  jest.clearAllMocks()
})

describe('AuthSessionProvider', () => {
  it('cold start with stored identity + valid cached session → authenticated', async () => {
    const fake = createFakeRuntime({
      data: validSession('user-1'),
      isPending: false
    })
    const storage = createFakeStorage({ version: 1, userId: 'user-1' })
    const { result } = await renderHook(() => useAuthSession(), {
      wrapper: makeWrapper(fake.runtime, storage.storage)
    })

    await waitFor(() => expect(result.current.phase).toBe('authenticated'))
    expect(result.current.status).toBe('valid')
    expect(result.current.identity).toEqual({ version: 1, userId: 'user-1' })
    expect(fake.getSession).not.toHaveBeenCalled()
  })

  it('cold start offline with no stored identity → anonymous and no network call', async () => {
    const fake = createFakeRuntime({ data: null, isPending: false })
    fake.isOnline.mockResolvedValue(false)
    const storage = createFakeStorage(null)
    const { result } = await renderHook(() => useAuthSession(), {
      wrapper: makeWrapper(fake.runtime, storage.storage)
    })

    await waitFor(() => expect(result.current.phase).toBe('anonymous'))
    expect(fake.getSession).not.toHaveBeenCalled()
    expect(result.current.status).toBe('unknown')
    expect(result.current.identity).toBeNull()
  })

  it('cold start online, server confirms no session → anonymous + status=expired', async () => {
    const fake = createFakeRuntime({ data: null, isPending: false })
    fake.getSession.mockResolvedValue({ data: null, error: null })
    const storage = createFakeStorage(null)
    const { result } = await renderHook(() => useAuthSession(), {
      wrapper: makeWrapper(fake.runtime, storage.storage)
    })

    await waitFor(() => expect(result.current.phase).toBe('anonymous'))
    expect(fake.getSession).toHaveBeenCalledTimes(1)
    expect(result.current.status).toBe('expired')
    expect(result.current.identity).toBeNull()
  })

  it('cold start online, server returns fresh user → authenticated + identity persisted', async () => {
    const fake = createFakeRuntime({ data: null, isPending: false })
    fake.getSession.mockResolvedValue({
      data: validSession('user-42'),
      error: null
    })
    const storage = createFakeStorage(null)
    const { result } = await renderHook(() => useAuthSession(), {
      wrapper: makeWrapper(fake.runtime, storage.storage)
    })

    await waitFor(() =>
      expect(result.current.identity).toEqual({
        version: 1,
        userId: 'user-42'
      })
    )
    expect(result.current.phase).toBe('authenticated')
    expect(result.current.status).toBe('valid')
    expect(storage.writeMock).toHaveBeenCalledWith('user-42')
  })

  it('schedules a retry when getSession returns an error', async () => {
    jest.useFakeTimers()
    try {
      const fake = createFakeRuntime({ data: null, isPending: false })
      fake.getSession
        .mockResolvedValueOnce({ data: null, error: { message: 'network' } })
        .mockResolvedValueOnce({
          data: validSession('user-retry'),
          error: null
        })
      const storage = createFakeStorage(null)
      const { result } = await renderHook(() => useAuthSession(), {
        wrapper: makeWrapper(fake.runtime, storage.storage)
      })

      await waitFor(() => expect(fake.getSession).toHaveBeenCalledTimes(1))

      await act(async () => {
        jest.advanceTimersByTime(5_000)
      })

      await waitFor(() => expect(fake.getSession).toHaveBeenCalledTimes(2))
      await waitFor(() =>
        expect(result.current.identity).toEqual({
          version: 1,
          userId: 'user-retry'
        })
      )
    } finally {
      jest.useRealTimers()
    }
  })

  it('re-runs when the session snapshot changes after bootstrapping', async () => {
    const fake = createFakeRuntime({ data: null, isPending: false })
    fake.getSession.mockResolvedValue({ data: null, error: null })
    const storage = createFakeStorage(null)
    const { result } = await renderHook(() => useAuthSession(), {
      wrapper: makeWrapper(fake.runtime, storage.storage)
    })

    await waitFor(() => expect(result.current.status).toBe('expired'))
    expect(fake.getSession).toHaveBeenCalledTimes(1)

    await act(async () => {
      fake.setSession({ data: validSession('later-user'), isPending: false })
    })

    await waitFor(() =>
      expect(result.current.identity).toEqual({
        version: 1,
        userId: 'later-user'
      })
    )
    expect(result.current.status).toBe('valid')
    expect(result.current.phase).toBe('authenticated')
  })

  it('refetches when connectivity returns', async () => {
    const fake = createFakeRuntime({ data: null, isPending: false })
    fake.isOnline.mockResolvedValue(false)
    const storage = createFakeStorage(null)
    const { result } = await renderHook(() => useAuthSession(), {
      wrapper: makeWrapper(fake.runtime, storage.storage)
    })

    await waitFor(() => expect(result.current.phase).toBe('anonymous'))
    expect(fake.getSession).not.toHaveBeenCalled()

    fake.isOnline.mockResolvedValue(true)
    fake.getSession.mockResolvedValue({
      data: validSession('reconnected-user'),
      error: null
    })

    await act(async () => {
      fake.emitConnectivity(true)
    })

    await waitFor(() =>
      expect(result.current.identity).toEqual({
        version: 1,
        userId: 'reconnected-user'
      })
    )
  })

  it('refetches when the app returns to the foreground', async () => {
    const fake = createFakeRuntime({ data: null, isPending: false })
    fake.getSession.mockResolvedValue({ data: null, error: null })
    const storage = createFakeStorage(null)
    const { result } = await renderHook(() => useAuthSession(), {
      wrapper: makeWrapper(fake.runtime, storage.storage)
    })

    await waitFor(() => expect(result.current.status).toBe('expired'))

    fake.getSession.mockResolvedValue({
      data: validSession('resumed-user'),
      error: null
    })

    await act(async () => {
      fake.emitForeground()
    })

    await waitFor(() =>
      expect(result.current.identity).toEqual({
        version: 1,
        userId: 'resumed-user'
      })
    )
  })

  it('debounces overlapping revalidations while one is in flight', async () => {
    let resolveWrite!: (value: LocalIdentity) => void
    const storage = createFakeStorage(null)
    storage.writeMock.mockImplementation(
      () =>
        new Promise(r => {
          resolveWrite = r
        })
    )

    const fake = createFakeRuntime({
      data: validSession('user-1'),
      isPending: false
    })
    const { result } = await renderHook(() => useAuthSession(), {
      wrapper: makeWrapper(fake.runtime, storage.storage)
    })

    await act(async () => {
      fake.setSession({ data: validSession('user-1'), isPending: false })
    })
    await act(async () => {
      fake.setSession({ data: validSession('user-1'), isPending: false })
    })

    expect(storage.writeMock).toHaveBeenCalledTimes(1)

    await act(async () => {
      resolveWrite({ version: 1, userId: 'user-1' })
    })

    await waitFor(() => expect(result.current.phase).toBe('authenticated'))
    expect(storage.writeMock).toHaveBeenCalledTimes(1)
    expect(result.current.identity).toEqual({ version: 1, userId: 'user-1' })
  })

  it('signOut() clears identity through the port and calls disconnectAndSignOut once', async () => {
    const fake = createFakeRuntime({
      data: validSession('user-1'),
      isPending: false
    })
    const storage = createFakeStorage({ version: 1, userId: 'user-1' })
    const { result } = await renderHook(() => useAuthSession(), {
      wrapper: makeWrapper(fake.runtime, storage.storage)
    })

    await waitFor(() => expect(result.current.phase).toBe('authenticated'))

    await act(async () => {
      await result.current.signOut()
    })

    expect(disconnectAndSignOutMock).toHaveBeenCalledTimes(1)
    expect(storage.clearMock).toHaveBeenCalledTimes(1)
    expect(result.current.phase).toBe('anonymous')
    expect(result.current.identity).toBeNull()
  })

  it('signs out on this device when the stored identity cannot be removed', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const { result, storage } = await renderSignedIn()
    storage.clearMock.mockRejectedValueOnce(new Error('keychain locked'))

    await act(async () => {
      await result.current.signOut()
    })

    expect(result.current.phase).toBe('anonymous')
  })

  it('asks before dropping unsynced changes and keeps the session on cancel', async () => {
    queueStatsMock.mockResolvedValueOnce({ count: 3, size: null })
    confirmMock.mockImplementationOnce((_title, _message, options) =>
      options?.onCancel?.()
    )
    const { result } = await renderSignedIn()

    await act(async () => {
      await result.current.signOut()
    })

    expect(confirmMock.mock.calls[0][1]).toContain('3')
    expect(disconnectAndSignOutMock).not.toHaveBeenCalled()
    expect(result.current.phase).toBe('authenticated')
  })

  it('advises signing in only when the session has expired', async () => {
    const fake = createFakeRuntime({ data: null, isPending: false })
    fake.isOnline.mockResolvedValue(false)
    const storage = createFakeStorage({ version: 1, userId: 'user-1' })
    const { result } = await renderHook(() => useAuthSession(), {
      wrapper: makeWrapper(fake.runtime, storage.storage)
    })
    await waitFor(() => expect(result.current.phase).toBe('authenticated'))

    async function expectSignOutAdvice(advice: string) {
      queueStatsMock.mockResolvedValueOnce({ count: 3, size: null })
      confirmMock.mockImplementationOnce((_title, _message, options) =>
        options?.onCancel?.()
      )
      await act(() => result.current.signOut())
      expect(confirmMock.mock.lastCall?.[1]).toMatch(/^You have 3 changes /)
      expect(confirmMock.mock.lastCall?.[1]).toContain(advice)
    }

    expect(result.current.status).toBe('unknown')
    await expectSignOutAdvice('wait for syncing to finish')

    await act(async () =>
      fake.setSession({ data: validSession('user-1'), isPending: false })
    )
    expect(result.current.status).toBe('valid')
    await expectSignOutAdvice('wait for syncing to finish')

    await act(async () => result.current.markExpired())
    await expectSignOutAdvice('Sign in again first')
  })

  it('warns, then signs out and resets the database when it cannot be opened', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    queueStatsMock.mockRejectedValueOnce(new Error('database is corrupted'))
    disconnectAndSignOutMock.mockResolvedValueOnce({ databaseCleared: false })
    confirmMock.mockImplementationOnce((_title, _message, options) =>
      options?.onConfirm?.()
    )
    const { result, storage } = await renderSignedIn()

    await act(async () => {
      await result.current.signOut()
    })

    expect(confirmMock.mock.calls[0][1]).toContain("couldn't check for changes")
    expect(storage.clearMock).toHaveBeenCalledTimes(1)
    expect(result.current.phase).toBe('anonymous')
    expect(deleteDatabaseFile).toHaveBeenCalledTimes(1)
    expect(reloadAppAsync).toHaveBeenCalledTimes(1)
  })

  it('does not wait forever for a database that never opens', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    const { result } = await renderSignedIn()
    queueStatsMock.mockReturnValueOnce(new Promise(() => {}))
    jest.useFakeTimers()
    try {
      await act(async () => {
        void result.current.signOut()
        await jest.advanceTimersByTimeAsync(2_000)
      })
      expect(confirmMock).toHaveBeenCalledTimes(1)
    } finally {
      jest.useRealTimers()
    }
  })

  it('discardLocalAccount() signs out without asking, once for overlapping calls', async () => {
    queueStatsMock.mockResolvedValueOnce({ count: 3, size: null })
    const { result } = await renderSignedIn()

    await act(async () => {
      const { discardLocalAccount } = result.current
      await Promise.all([discardLocalAccount(), discardLocalAccount()])
    })
    queueStatsMock.mockReset().mockResolvedValue({ count: 0, size: null })

    expect(confirmMock).not.toHaveBeenCalled()
    expect(disconnectAndSignOutMock).toHaveBeenCalledTimes(1)
    expect(result.current.phase).toBe('anonymous')
  })

  it('does not re-adopt a session that arrives after sign-out', async () => {
    const { result, fake, storage } = await renderSignedIn()

    await act(async () => {
      await result.current.signOut()
    })
    // A session response that was already on its way can arrive after sign-out
    // has removed the cookie, so Better Auth shows the old session again.
    fake.hasStoredSession.mockResolvedValue(false)
    await act(async () => fake.emitForeground())

    expect(result.current.phase).toBe('anonymous')
    expect(storage.writeMock).not.toHaveBeenCalled()
  })

  it('does not report an expired session while signing out', async () => {
    const { result, fake } = await renderSignedIn()
    let finishSignOut!: () => void
    disconnectAndSignOutMock.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finishSignOut = () => resolve({ databaseCleared: true })
        })
    )

    let signOut!: Promise<void>
    await act(async () => {
      signOut = result.current.signOut()
    })
    // Better Auth drops the session before it sends the sign-out request.
    await act(async () => fake.setSession({ data: null, isPending: false }))
    expect(result.current.status).toBe('valid')

    await act(async () => {
      finishSignOut()
      await signOut
    })
    expect(result.current.phase).toBe('anonymous')
    expect(result.current.status).toBe('unknown')
  })

  it('stays on the name screen while signing out from it', async () => {
    const fake = createFakeRuntime({
      data: validSession('user-1', ''),
      isPending: false
    })
    const storage = createFakeStorage({ version: 1, userId: 'user-1' })
    const { result } = await renderHook(() => useAuthSession(), {
      wrapper: makeWrapper(fake.runtime, storage.storage)
    })
    await waitFor(() => expect(result.current.phase).toBe('incomplete-profile'))
    let finishSignOut!: () => void
    disconnectAndSignOutMock.mockReturnValueOnce(
      new Promise(resolve => {
        finishSignOut = () => resolve({ databaseCleared: true })
      })
    )

    let signOut!: Promise<void>
    await act(async () => {
      signOut = result.current.signOut()
    })
    await act(async () => fake.setSession({ data: null, isPending: false }))
    expect(result.current.phase).toBe('incomplete-profile')

    await act(async () => {
      finishSignOut()
      await signOut
    })
    expect(result.current.phase).toBe('anonymous')
  })

  it('ignores a session check that was in flight during sign-out', async () => {
    const { result, fake, storage } = await renderSignedIn()
    let answerCheck!: (result: SessionFetchResult) => void
    fake.getSession.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          answerCheck = resolve
        })
    )
    await act(async () => fake.setSession({ data: null, isPending: false }))
    expect(fake.getSession).toHaveBeenCalledTimes(1)

    await act(async () => {
      await result.current.signOut()
    })
    await act(async () =>
      answerCheck({ data: validSession('user-1'), error: null })
    )

    expect(result.current.phase).toBe('anonymous')
    expect(storage.writeMock).not.toHaveBeenCalled()
  })

  it('ignores a session check that sign-out overtakes', async () => {
    let answerStoredSession!: (hasSession: boolean) => void
    const fake = createFakeRuntime({
      data: validSession('user-1'),
      isPending: false
    })
    fake.hasStoredSession.mockReturnValue(
      new Promise(resolve => {
        answerStoredSession = resolve
      })
    )
    const storage = createFakeStorage(null)
    const { result } = await renderHook(() => useAuthSession(), {
      wrapper: makeWrapper(fake.runtime, storage.storage)
    })

    await act(async () => {
      await result.current.signOut()
    })
    await act(async () => answerStoredSession(true))

    expect(storage.writeMock).not.toHaveBeenCalled()
    expect(result.current.phase).toBe('anonymous')
  })

  it('does not report an expired session for a check that sign-out overtakes', async () => {
    let answerCheck!: (result: SessionFetchResult) => void
    const { result, fake } = await renderSignedIn()
    fake.getSession.mockReturnValueOnce(
      new Promise(resolve => {
        answerCheck = resolve
      })
    )
    await act(async () => fake.setSession({ data: null, isPending: false }))
    expect(fake.getSession).toHaveBeenCalledTimes(1)

    await act(async () => {
      await result.current.signOut()
    })
    await act(async () => answerCheck({ data: null, error: null }))

    expect(result.current.status).toBe('unknown')
  })

  it('ignores a session check that is answered while signing out', async () => {
    let answerCheck!: (result: SessionFetchResult) => void
    let finishSignOut!: () => void
    const { result, fake } = await renderSignedIn()
    fake.getSession.mockReturnValueOnce(
      new Promise(resolve => {
        answerCheck = resolve
      })
    )
    disconnectAndSignOutMock.mockReturnValueOnce(
      new Promise(resolve => {
        finishSignOut = () => resolve({ databaseCleared: true })
      })
    )
    await act(async () => fake.setSession({ data: null, isPending: false }))

    let signOut!: Promise<void>
    await act(async () => {
      signOut = result.current.signOut()
    })
    await act(async () => answerCheck({ data: null, error: null }))
    expect(result.current.status).toBe('valid')

    await act(async () => {
      finishSignOut()
      await signOut
    })
    expect(result.current.phase).toBe('anonymous')
  })

  it('never lets another account take over the local data', async () => {
    const { result, fake, storage } = await renderSignedIn()

    await act(async () => {
      fake.setSession({ data: validSession('user-2'), isPending: false })
    })

    await waitFor(() => expect(result.current.status).toBe('expired'))
    expect(storage.writeMock).not.toHaveBeenCalled()
    expect(result.current.identity?.userId).toBe('user-1')
    expect(result.current.session).toBeNull()

    await act(async () => {
      fake.setSession({ data: validSession('user-1'), isPending: false })
    })
    await waitFor(() => expect(result.current.status).toBe('valid'))
  })

  it('compares with the stored owner even when it loads late', async () => {
    const releaseRead: (() => void)[] = []
    const storage = createFakeStorage(null)
    storage.readMock.mockImplementation(
      () =>
        new Promise(resolve => {
          releaseRead.push(() => resolve({ version: 1, userId: 'owner' }))
        })
    )
    const fake = createFakeRuntime({
      data: validSession('someone-else'),
      isPending: false
    })
    const { result } = await renderHook(() => useAuthSession(), {
      wrapper: makeWrapper(fake.runtime, storage.storage)
    })

    await act(async () => releaseRead.forEach(release => release()))

    await waitFor(() => expect(result.current.status).toBe('expired'))
    expect(result.current.identity?.userId).toBe('owner')
    expect(storage.writeMock).not.toHaveBeenCalled()
  })

  it('does not mistake an unreadable owner for no owner', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    const storage = createFakeStorage({ version: 1, userId: 'owner' })
    storage.readMock.mockRejectedValueOnce(new Error('keychain is locked'))
    const fake = createFakeRuntime({ data: null, isPending: false })
    const { result } = await renderHook(() => useAuthSession(), {
      wrapper: makeWrapper(fake.runtime, storage.storage)
    })
    await waitFor(() => expect(result.current.phase).toBe('anonymous'))

    await act(async () => {
      fake.setSession({ data: validSession('someone-else'), isPending: false })
    })

    // Back in the owner's data, which only signing out releases.
    await waitFor(() => expect(result.current.phase).toBe('authenticated'))
    expect(result.current.identity?.userId).toBe('owner')
    expect(result.current.status).toBe('expired')
    expect(result.current.session).toBeNull()
    expect(storage.writeMock).not.toHaveBeenCalled()
  })

  it('does not wait for the network when no session is stored', async () => {
    const fake = createFakeRuntime({ data: null, isPending: true })
    fake.hasStoredSession.mockResolvedValue(false)
    const { result } = await renderHook(() => useAuthSession(), {
      wrapper: makeWrapper(fake.runtime, createFakeStorage(null).storage)
    })

    await waitFor(() => expect(result.current.phase).toBe('anonymous'))
  })

  it('stops waiting for a slow session request after five seconds', async () => {
    jest.useFakeTimers()
    try {
      const fake = createFakeRuntime({ data: null, isPending: true })
      const { result } = await renderHook(() => useAuthSession(), {
        wrapper: makeWrapper(fake.runtime, createFakeStorage(null).storage)
      })
      expect(result.current.phase).toBe('loading')

      await act(async () => {
        await jest.advanceTimersByTimeAsync(5_000)
      })
      expect(result.current.phase).toBe('anonymous')
    } finally {
      jest.useRealTimers()
    }
  })

  it('keeps the session and retries when the request rejects', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    jest.useFakeTimers()
    try {
      const fake = createFakeRuntime({ data: null, isPending: false })
      fake.getSession
        .mockRejectedValueOnce(new TypeError('Network request failed'))
        .mockResolvedValueOnce({ data: validSession('user-1'), error: null })
      const { result } = await renderHook(() => useAuthSession(), {
        wrapper: makeWrapper(
          fake.runtime,
          createFakeStorage({ version: 1, userId: 'user-1' }).storage
        )
      })
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0)
      })
      expect(result.current.phase).toBe('authenticated')
      expect(result.current.status).toBe('unknown')

      await act(async () => {
        await jest.advanceTimersByTimeAsync(5_000)
      })
      expect(result.current.status).toBe('valid')
    } finally {
      jest.useRealTimers()
    }
  })

  it('waits longer after each failed check and starts over after a success', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    jest.useFakeTimers()
    const advance = (ms: number) =>
      act(async () => {
        await jest.advanceTimersByTimeAsync(ms)
      })
    try {
      const failure = new TypeError('Network request failed')
      const fake = createFakeRuntime({ data: null, isPending: false })
      fake.getSession
        .mockResolvedValue({ data: validSession('user-1'), error: null })
        .mockRejectedValueOnce(failure)
        .mockRejectedValueOnce(failure)
      const { result } = await renderHook(() => useAuthSession(), {
        wrapper: makeWrapper(
          fake.runtime,
          createFakeStorage({ version: 1, userId: 'user-1' }).storage
        )
      })
      await advance(0)
      expect(fake.getSession).toHaveBeenCalledTimes(1)

      await advance(5_000)
      expect(fake.getSession).toHaveBeenCalledTimes(2)
      await advance(5_000)
      expect(fake.getSession).toHaveBeenCalledTimes(2)
      await advance(5_000)
      expect(fake.getSession).toHaveBeenCalledTimes(3)
      expect(result.current.status).toBe('valid')

      fake.getSession.mockRejectedValueOnce(failure)
      await act(async () => fake.emitForeground())
      expect(fake.getSession).toHaveBeenCalledTimes(4)
      await advance(5_000)
      expect(fake.getSession).toHaveBeenCalledTimes(5)
    } finally {
      jest.useRealTimers()
    }
  })

  it('re-runs a revalidation requested while one was in flight', async () => {
    let answerFirst!: (result: SessionFetchResult) => void
    const fake = createFakeRuntime({ data: null, isPending: false })
    fake.getSession.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          answerFirst = resolve
        })
    )
    const { result } = await renderHook(() => useAuthSession(), {
      wrapper: makeWrapper(
        fake.runtime,
        createFakeStorage({ version: 1, userId: 'user-1' }).storage
      )
    })
    await waitFor(() => expect(fake.getSession).toHaveBeenCalledTimes(1))

    await act(async () => {
      fake.setSession({ data: validSession('user-1'), isPending: false })
    })
    await act(async () => answerFirst({ data: null, error: null }))

    await waitFor(() => expect(result.current.status).toBe('valid'))
  })

  it('lets another person sign in and sign out after the first one signed out', async () => {
    const { result, fake, storage } = await renderSignedIn()
    await act(() => result.current.signOut())

    await act(async () =>
      fake.setSession({ data: validSession('user-2'), isPending: false })
    )

    expect(result.current.phase).toBe('authenticated')
    expect(result.current.status).toBe('valid')
    expect(storage.writeMock).toHaveBeenCalledWith('user-2')

    await act(() => result.current.signOut())
    expect(disconnectAndSignOutMock).toHaveBeenCalledTimes(2)
    expect(result.current.phase).toBe('anonymous')
  })

  it('does not reset the database or reload the app after a clean sign-out', async () => {
    const { result } = await renderSignedIn()
    await act(() => result.current.signOut())

    expect(result.current.phase).toBe('anonymous')
    expect(deleteDatabaseFile).not.toHaveBeenCalled()
    expect(reloadAppAsync).not.toHaveBeenCalled()
  })

  it('retries at least once a minute during a long outage', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    jest.useFakeTimers()
    try {
      const fake = createFakeRuntime({ data: null, isPending: false })
      fake.getSession.mockRejectedValue(new TypeError('Network request failed'))
      await renderHook(() => useAuthSession(), {
        wrapper: makeWrapper(
          fake.runtime,
          createFakeStorage({ version: 1, userId: 'user-1' }).storage
        )
      })
      await act(() => jest.advanceTimersByTimeAsync(20 * 60_000))
      const checks = fake.getSession.mock.calls.length

      await act(() => jest.advanceTimersByTimeAsync(60_000))
      expect(fake.getSession).toHaveBeenCalledTimes(checks + 1)
    } finally {
      jest.useRealTimers()
    }
  })

  it('keeps one retry scheduled when several checks fail in a row', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    jest.useFakeTimers()
    try {
      const fake = createFakeRuntime({ data: null, isPending: false })
      fake.getSession.mockRejectedValue(new TypeError('Network request failed'))
      await renderHook(() => useAuthSession(), {
        wrapper: makeWrapper(
          fake.runtime,
          createFakeStorage({ version: 1, userId: 'user-1' }).storage
        )
      })
      await act(() => jest.advanceTimersByTimeAsync(0))
      for (let i = 0; i < 2; i++) await act(async () => fake.emitForeground())
      expect(fake.getSession).toHaveBeenCalledTimes(3)

      await act(() => jest.advanceTimersByTimeAsync(12_000))
      expect(fake.getSession).toHaveBeenCalledTimes(4)
    } finally {
      jest.useRealTimers()
    }
  })
})
