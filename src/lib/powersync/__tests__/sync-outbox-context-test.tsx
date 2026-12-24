import { act, renderHook } from '@testing-library/react-native'
import React from 'react'

import { useAuthSession } from '@/lib/auth/session'

import { createSyncOutbox } from '../sync-outbox'
import {
  SyncOutboxProvider,
  useSyncOutbox,
  useSyncRejections
} from '../sync-outbox-context'

jest.mock('@/lib/auth/session', () => ({ useAuthSession: jest.fn() }))
const useAuthSessionMock = useAuthSession as jest.Mock

beforeEach(() => useAuthSessionMock.mockReturnValue({ phase: 'authenticated' }))

const rejection = {
  table: 'generators',
  op: 'insert' as const,
  id: 'g1',
  reason: 'FK violation'
}

function wrap(outbox: ReturnType<typeof createSyncOutbox>) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <SyncOutboxProvider outbox={outbox}>{children}</SyncOutboxProvider>
  }
}

describe('useSyncOutbox', () => {
  it('throws when used outside a SyncOutboxProvider', async () => {
    const consoleErrorSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {})

    await expect(renderHook(() => useSyncOutbox())).rejects.toThrow(
      'useSyncOutbox must be used inside SyncOutboxProvider'
    )

    consoleErrorSpy.mockRestore()
  })

  it('returns the outbox instance provided to the provider', async () => {
    const outbox = createSyncOutbox({ now: () => 1 })
    const { result } = await renderHook(() => useSyncOutbox(), {
      wrapper: wrap(outbox)
    })
    expect(result.current).toBe(outbox)
  })
})

describe('useSyncRejections', () => {
  it('re-renders with the latest rejections after recordRejection', async () => {
    const outbox = createSyncOutbox({ now: () => 42 })
    const { result } = await renderHook(() => useSyncRejections(), {
      wrapper: wrap(outbox)
    })

    expect(result.current).toEqual([])

    await act(() =>
      outbox.recordRejection({
        table: 'generator',
        op: 'insert',
        id: 'g1',
        reason: 'FK violation'
      })
    )

    expect(result.current).toEqual([
      {
        table: 'generator',
        op: 'insert',
        id: 'g1',
        reason: 'FK violation',
        timestamp: 42
      }
    ])
  })

  it('returns a stable reference across renders when nothing changed', async () => {
    const outbox = createSyncOutbox({ now: () => 1 })
    const { result, rerender } = await renderHook(() => useSyncRejections(), {
      wrapper: wrap(outbox)
    })
    const first = result.current
    await rerender({})
    expect(result.current).toBe(first)
  })

  it('returns a new reference after clear()', async () => {
    const outbox = createSyncOutbox({ now: () => 1 })
    const { result } = await renderHook(() => useSyncRejections(), {
      wrapper: wrap(outbox)
    })

    await act(() =>
      outbox.recordRejection({
        table: 'generator',
        op: 'insert',
        id: 'g1',
        reason: 'FK violation'
      })
    )
    const populated = result.current

    await act(() => outbox.clear())
    expect(result.current).not.toBe(populated)
    expect(result.current).toEqual([])
  })
})

describe('SyncOutboxProvider', () => {
  it('keeps rejections while signed in, even with an expired session', async () => {
    const outbox = createSyncOutbox()
    outbox.recordRejection(rejection)
    useAuthSessionMock.mockReturnValue({
      phase: 'authenticated',
      status: 'expired'
    })

    const { result } = await renderHook(() => useSyncRejections(), {
      wrapper: wrap(outbox)
    })
    expect(result.current).toHaveLength(1)
  })

  it('clears rejections on sign-out so the next account does not see them', async () => {
    const outbox = createSyncOutbox()
    outbox.recordRejection(rejection)
    const { result, rerender } = await renderHook(() => useSyncRejections(), {
      wrapper: wrap(outbox)
    })
    expect(result.current).toHaveLength(1)

    useAuthSessionMock.mockReturnValue({ phase: 'anonymous' })
    await rerender({})

    expect(result.current).toEqual([])
    expect(createSyncOutbox().getRejections()).toEqual([])
  })

  it('keeps the restored rejections while the account is still loading', async () => {
    createSyncOutbox().recordRejection(rejection)
    useAuthSessionMock.mockReturnValue({ phase: 'loading' })

    const outbox = createSyncOutbox()
    const { result, rerender } = await renderHook(() => useSyncRejections(), {
      wrapper: wrap(outbox)
    })
    useAuthSessionMock.mockReturnValue({ phase: 'authenticated' })
    await rerender({})

    expect(result.current).toHaveLength(1)
    expect(createSyncOutbox().getRejections()).toHaveLength(1)
  })
})
