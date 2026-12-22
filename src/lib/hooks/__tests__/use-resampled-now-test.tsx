import { renderHook } from '@testing-library/react-native'

import { useResampledNow } from '../use-resampled-now'

it('returns the same Date reference while the key is unchanged', async () => {
  const { result, rerender } = await renderHook(
    ({ key }: { key: string }) => useResampledNow(key),
    { initialProps: { key: 'a' } }
  )
  const first = result.current
  await rerender({ key: 'a' })
  expect(result.current).toBe(first)
})

it('resamples a new Date when the key changes', async () => {
  const { result, rerender } = await renderHook(
    ({ key }: { key: string }) => useResampledNow(key),
    { initialProps: { key: 'a' } }
  )
  const first = result.current
  await rerender({ key: 'b' })
  expect(result.current).not.toBe(first)
})
