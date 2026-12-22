import { act, renderHook } from '@testing-library/react-native'

import { useFormState } from '../use-form-state'

describe('useFormState', () => {
  it('initializes with the provided values and clean state', async () => {
    const { result } = await renderHook(() =>
      useFormState({ name: 'Alice', age: 30 })
    )
    expect(result.current.values).toEqual({ name: 'Alice', age: 30 })
    expect(result.current.isDirty).toBe(false)
    expect(result.current.fieldErrors).toEqual({})
  })

  it('marks the form as dirty after set', async () => {
    const { result } = await renderHook(() => useFormState({ name: 'Alice' }))
    await act(() => result.current.set('name', 'Bob'))
    expect(result.current.values.name).toBe('Bob')
    expect(result.current.isDirty).toBe(true)
  })

  it('returns to clean when values match the pristine snapshot', async () => {
    const { result } = await renderHook(() => useFormState({ name: 'Alice' }))
    await act(() => result.current.set('name', 'Bob'))
    expect(result.current.isDirty).toBe(true)
    await act(() => result.current.set('name', 'Alice'))
    expect(result.current.isDirty).toBe(false)
  })

  it('compares Date values structurally for dirty tracking', async () => {
    const initial = new Date('2026-01-01T00:00:00Z')
    const { result } = await renderHook(() => useFormState({ at: initial }))
    await act(() => result.current.set('at', new Date('2026-01-01T00:00:00Z')))
    expect(result.current.isDirty).toBe(false)
    await act(() => result.current.set('at', new Date('2026-02-01T00:00:00Z')))
    expect(result.current.isDirty).toBe(true)
  })

  it('clears the matching field error on set', async () => {
    const { result } = await renderHook(() => useFormState({ name: 'Alice' }))
    await act(() => result.current.setFieldErrors({ name: 'too short' }))
    expect(result.current.fieldErrors.name).toBe('too short')
    await act(() => result.current.set('name', 'Bob'))
    expect(result.current.fieldErrors.name).toBeUndefined()
  })

  it('clearFieldError removes the named error only', async () => {
    const { result } = await renderHook(() =>
      useFormState({ name: 'Alice', age: 30 })
    )
    await act(() => result.current.setFieldErrors({ name: 'a', age: 'b' }))
    await act(() => result.current.clearFieldError('name'))
    expect(result.current.fieldErrors.name).toBeUndefined()
    expect(result.current.fieldErrors.age).toBe('b')
  })

  it('patch merges multiple fields at once', async () => {
    const { result } = await renderHook(() =>
      useFormState({ name: 'Alice', age: 30 })
    )
    await act(() => result.current.patch({ name: 'Bob', age: 31 }))
    expect(result.current.values).toEqual({ name: 'Bob', age: 31 })
  })

  it('reset() returns to the pristine snapshot', async () => {
    const { result } = await renderHook(() => useFormState({ name: 'Alice' }))
    await act(() => result.current.set('name', 'Bob'))
    await act(() => result.current.reset())
    expect(result.current.values.name).toBe('Alice')
    expect(result.current.isDirty).toBe(false)
  })

  it('reset(next) re-baselines pristine to the new snapshot', async () => {
    const { result } = await renderHook(() => useFormState({ name: 'Alice' }))
    await act(() => result.current.reset({ name: 'Carol' }))
    expect(result.current.values.name).toBe('Carol')
    expect(result.current.isDirty).toBe(false)
  })

  it('re-seeds untouched fields and keeps edited ones', async () => {
    const initialA = { name: 'Alice', age: 30 }
    const initialB = { name: 'Bob', age: 25 }
    const { result, rerender } = await renderHook(
      ({ initial }: { initial: typeof initialA }) => useFormState(initial),
      { initialProps: { initial: initialA } }
    )

    await act(() => result.current.set('name', 'Edited'))
    await rerender({ initial: initialB })
    expect(result.current.values).toEqual({ name: 'Edited', age: 25 })
    expect(result.current.isDirty).toBe(true)

    await act(() => result.current.reset())
    expect(result.current.values).toEqual(initialB)
  })

  it('drops only the errors of fields whose value a re-seed changed', async () => {
    const seed = { name: 'Alice', age: 30, city: '' }
    const { result, rerender } = await renderHook(
      ({ initial }: { initial: typeof seed }) => useFormState(initial),
      { initialProps: { initial: seed } }
    )
    await act(() => result.current.set('name', 'x'))
    await act(() =>
      result.current.setFieldErrors({ name: 'a', age: 'b', city: 'c' })
    )

    await rerender({ initial: { name: 'Bob', age: 25, city: '' } })
    expect(result.current.values).toEqual({ name: 'x', age: 25, city: '' })
    expect(result.current.fieldErrors).toEqual({ name: 'a', city: 'c' })
  })

  it('does not re-seed when the same initial reference is passed', async () => {
    const seed = { name: 'Alice' }
    const { result, rerender } = await renderHook(
      ({ initial }: { initial: typeof seed }) => useFormState(initial),
      { initialProps: { initial: seed } }
    )
    await act(() => result.current.set('name', 'Edited'))
    await rerender({ initial: seed })
    expect(result.current.values.name).toBe('Edited')
  })
})
