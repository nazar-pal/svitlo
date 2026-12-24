import { act, renderHook } from '@testing-library/react-native'

import { useSingleFlight } from '../use-single-flight'

describe('useSingleFlight', () => {
  it('runs only the first of two calls made in the same tick', async () => {
    const task = jest.fn().mockResolvedValue(undefined)
    const { result } = await renderHook(() => useSingleFlight())

    await act(async () => {
      await Promise.all([result.current.run(task), result.current.run(task)])
    })

    expect(task).toHaveBeenCalledTimes(1)
    expect(result.current.isPending).toBe(false)
  })

  it('accepts a new call after the previous one fails', async () => {
    const { result } = await renderHook(() => useSingleFlight())

    await act(async () => {
      await expect(
        result.current.run(() => Promise.reject(new Error('network')))
      ).rejects.toThrow('network')
    })

    const retry = jest.fn().mockResolvedValue(undefined)
    await act(async () => {
      await result.current.run(retry)
    })
    expect(retry).toHaveBeenCalledTimes(1)
  })

  it('is pending until the task settles', async () => {
    let finish = () => {}
    const task = () => new Promise<void>(resolve => (finish = resolve))
    const { result } = await renderHook(() => useSingleFlight())

    await act(async () => void result.current.run(task))
    expect(result.current.isPending).toBe(true)

    await act(async () => finish())
    expect(result.current.isPending).toBe(false)
  })
})
