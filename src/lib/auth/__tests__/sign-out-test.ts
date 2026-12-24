jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }))
jest.mock('@/lib/powersync/database', () => ({
  powersync: {
    database: { name: 'svitlo.db' },
    disconnectAndClear: jest.fn(async () => {})
  }
}))
jest.mock('@/lib/powersync/connector', () => ({ abortSyncRequests: jest.fn() }))
jest.mock('../auth-client', () => ({
  authClient: { signOut: jest.fn(async () => ({ data: null, error: null })) }
}))

import { open } from '@op-engineering/op-sqlite'

import { abortSyncRequests } from '@/lib/powersync/connector'
import { powersync } from '@/lib/powersync/database'

import { authClient } from '../auth-client'
import {
  deleteDatabaseFile,
  disconnectAndSignOut,
  signOutFromServer
} from '../sign-out'

const clearMock = jest.mocked(powersync.disconnectAndClear)
const signOutMock = jest.mocked(authClient.signOut)

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(console, 'warn').mockImplementation(() => {})
  jest.spyOn(console, 'error').mockImplementation(() => {})
})

describe('disconnectAndSignOut', () => {
  it('clears the database before it revokes the session', async () => {
    await expect(disconnectAndSignOut()).resolves.toEqual({
      databaseCleared: true
    })
    expect(clearMock.mock.invocationCallOrder[0]).toBeLessThan(
      signOutMock.mock.invocationCallOrder[0]
    )
  })

  it('cancels the sync requests that clearing the database would wait for', async () => {
    await disconnectAndSignOut()

    expect(abortSyncRequests).toHaveBeenCalledTimes(1)
    expect(
      jest.mocked(abortSyncRequests).mock.invocationCallOrder[0]
    ).toBeLessThan(clearMock.mock.invocationCallOrder[0])
  })

  it('finishes offline, when the sign-out request rejects', async () => {
    signOutMock.mockRejectedValueOnce(new TypeError('Network request failed'))

    await expect(disconnectAndSignOut()).resolves.toEqual({
      databaseCleared: true
    })
  })

  it('still signs out when the database is broken', async () => {
    clearMock.mockRejectedValueOnce(new Error('database is corrupted'))

    await expect(disconnectAndSignOut()).resolves.toEqual({
      databaseCleared: false
    })
    expect(signOutMock).toHaveBeenCalledTimes(1)
  })

  it('gives up on a database and a server that never answer', async () => {
    jest.useFakeTimers()
    try {
      clearMock.mockReturnValueOnce(new Promise(() => {}))
      signOutMock.mockReturnValueOnce(new Promise(() => {}))
      const result = disconnectAndSignOut()
      await jest.advanceTimersByTimeAsync(15_000)

      await expect(result).resolves.toEqual({ databaseCleared: false })
    } finally {
      jest.useRealTimers()
    }
  })
})

it('aborts a sign-out request that takes too long', async () => {
  const { signal } = new AbortController()
  const timeout = jest.spyOn(AbortSignal, 'timeout').mockReturnValue(signal)
  try {
    await signOutFromServer()
    expect(timeout).toHaveBeenCalledWith(5_000)
  } finally {
    timeout.mockRestore()
  }
  expect(signOutMock.mock.calls[0][0]?.fetchOptions?.signal).toBe(signal)
})

it('signOutFromServer never rejects', async () => {
  signOutMock.mockRejectedValueOnce(new TypeError('Network request failed'))
  await expect(signOutFromServer()).resolves.toBeUndefined()
})

it('deleteDatabaseFile deletes the PowerSync file and tolerates a failure', () => {
  const deleteFile = jest.fn()
  jest.mocked(open).mockImplementationOnce(
    // Only delete() is used.
    () => ({ delete: deleteFile }) as unknown as ReturnType<typeof open>
  )
  deleteDatabaseFile()
  expect(open).toHaveBeenCalledWith({ name: 'svitlo.db' })
  expect(deleteFile).toHaveBeenCalledTimes(1)

  jest.mocked(open).mockImplementationOnce(() => {
    throw new Error('cannot open')
  })
  expect(deleteDatabaseFile).not.toThrow()
})
