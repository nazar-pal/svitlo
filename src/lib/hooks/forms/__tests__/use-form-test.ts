import { act, renderHook, waitFor } from '@testing-library/react-native'
import { z } from 'zod'

import { fail, ok } from '@/data/shared/result'
import { useForm, validateWithZod } from '../use-form'

jest.mock('@/lib/haptics', () => ({
  notifySuccess: jest.fn()
}))

jest.mock('@/lib/i18n/translate-mutation-error', () => ({
  translateMutationError: (error: {
    code: string
    params?: { message?: string }
  }) => error.params?.message ?? error.code
}))

const { notifySuccess } = jest.requireMock<{
  notifySuccess: jest.Mock
}>('@/lib/haptics')

describe('useForm', () => {
  beforeEach(() => {
    jest.resetAllMocks()
  })

  describe('happy path', () => {
    it('runs build → mutate → onSuccess and clears formError', async () => {
      const mutate = jest.fn().mockResolvedValue(ok)
      const onSuccess = jest.fn()
      const { result } = await renderHook(() =>
        useForm({
          initial: { name: 'Alice' },
          build: values => ({ ok: true, data: values }),
          mutate,
          onSuccess
        })
      )

      await act(async () => {
        await result.current.submit()
      })

      expect(mutate).toHaveBeenCalledWith({ name: 'Alice' })
      expect(notifySuccess).toHaveBeenCalledTimes(1)
      expect(onSuccess).toHaveBeenCalledTimes(1)
      expect(result.current.formError).toBe('')
      expect(result.current.isSubmitting).toBe(false)
    })

    it('awaits an async onSuccess before submit resolves', async () => {
      const order: string[] = []
      const mutate = jest.fn().mockResolvedValue(ok)
      const onSuccess = jest.fn().mockImplementation(async () => {
        await Promise.resolve()
        order.push('onSuccess')
      })
      const { result } = await renderHook(() =>
        useForm({
          initial: { name: 'Alice' },
          build: values => ({ ok: true, data: values }),
          mutate,
          onSuccess
        })
      )

      await act(async () => {
        await result.current.submit()
        order.push('after-submit')
      })

      expect(order).toEqual(['onSuccess', 'after-submit'])
      expect(result.current.isSubmitting).toBe(false)
    })

    it('exposes form state via the form handle', async () => {
      const { result } = await renderHook(() =>
        useForm({
          initial: { name: 'Alice', age: 30 },
          build: values => ({ ok: true, data: values }),
          mutate: jest.fn().mockResolvedValue(ok)
        })
      )

      await act(() => result.current.form.set('name', 'Bob'))
      expect(result.current.form.values.name).toBe('Bob')
      expect(result.current.form.isDirty).toBe(true)
    })
  })

  describe('build failures', () => {
    it('writes fieldErrors from build into form state and skips mutate', async () => {
      const mutate = jest.fn().mockResolvedValue(ok)
      const { result } = await renderHook(() =>
        useForm({
          initial: { name: '' },
          build: () => ({
            ok: false,
            fieldErrors: { name: 'required' }
          }),
          mutate
        })
      )

      await act(async () => {
        await result.current.submit()
      })

      expect(mutate).not.toHaveBeenCalled()
      expect(result.current.form.fieldErrors.name).toBe('required')
    })

    it('writes formError from build and skips mutate', async () => {
      const mutate = jest.fn().mockResolvedValue(ok)
      const { result } = await renderHook(() =>
        useForm({
          initial: { startedAt: new Date(2), stoppedAt: new Date(1) },
          build: values => {
            if (values.stoppedAt <= values.startedAt)
              return { ok: false, formError: 'end before start' }
            return { ok: true, data: values }
          },
          mutate
        })
      )

      await act(async () => {
        await result.current.submit()
      })

      expect(mutate).not.toHaveBeenCalled()
      expect(result.current.formError).toBe('end before start')
    })

    it('aborts silently when build returns null', async () => {
      const mutate = jest.fn().mockResolvedValue(ok)
      const { result } = await renderHook(() =>
        useForm({
          initial: { name: 'Alice' },
          build: () => null,
          mutate
        })
      )

      await act(async () => {
        await result.current.submit()
      })

      expect(mutate).not.toHaveBeenCalled()
      expect(result.current.formError).toBe('')
      expect(result.current.form.fieldErrors).toEqual({})
    })

    it('clears formError on demand via clearFormError', async () => {
      const mutate = jest.fn().mockResolvedValue(fail('GENERATOR_NOT_FOUND'))
      const { result } = await renderHook(() =>
        useForm({
          initial: { name: 'Alice' },
          build: values => ({ ok: true, data: values }),
          mutate
        })
      )

      await act(async () => {
        await result.current.submit()
      })
      expect(result.current.formError).toBe('GENERATOR_NOT_FOUND')

      await act(() => result.current.clearFormError())
      expect(result.current.formError).toBe('')
    })

    it('clears stale formError before re-running build', async () => {
      const mutate = jest
        .fn()
        .mockResolvedValueOnce(fail('SESSION_NOT_FOUND'))
        .mockResolvedValueOnce(ok)
      const { result } = await renderHook(() =>
        useForm({
          initial: { name: 'Alice' },
          build: values => ({ ok: true, data: values }),
          mutate
        })
      )

      await act(async () => {
        await result.current.submit()
      })
      expect(result.current.formError).toBe('SESSION_NOT_FOUND')

      await act(async () => {
        await result.current.submit()
      })
      expect(result.current.formError).toBe('')
    })
  })

  describe('mutation failures', () => {
    it('routes mutation errors to formError without calling onSuccess', async () => {
      const mutate = jest
        .fn()
        .mockResolvedValue(fail('NOT_AUTHORIZED_FOR_GENERATOR'))
      const onSuccess = jest.fn()
      const { result } = await renderHook(() =>
        useForm({
          initial: { name: 'Alice' },
          build: values => ({ ok: true, data: values }),
          mutate,
          onSuccess
        })
      )

      await act(async () => {
        await result.current.submit()
      })

      expect(result.current.formError).toBe('NOT_AUTHORIZED_FOR_GENERATOR')
      expect(notifySuccess).not.toHaveBeenCalled()
      expect(onSuccess).not.toHaveBeenCalled()
    })

    it('surfaces external provider messages carried via AUTH_FAILED params', async () => {
      const mutate = jest
        .fn()
        .mockResolvedValue(fail('AUTH_FAILED', { message: 'Server is down' }))
      const { result } = await renderHook(() =>
        useForm({
          initial: { name: 'Alice' },
          build: values => ({ ok: true, data: values }),
          mutate
        })
      )

      await act(async () => {
        await result.current.submit()
      })

      expect(result.current.formError).toBe('Server is down')
    })

    it('clears the submitting flag even if mutate throws', async () => {
      const mutate = jest.fn().mockRejectedValue(new Error('network'))
      const { result } = await renderHook(() =>
        useForm({
          initial: { name: 'Alice' },
          build: values => ({ ok: true, data: values }),
          mutate
        })
      )

      await act(async () => {
        await expect(result.current.submit()).rejects.toThrow('network')
      })
      expect(result.current.isSubmitting).toBe(false)
    })
  })

  describe('shortCircuit', () => {
    it('skips build/mutate and calls onSuccess when shortCircuit is true', async () => {
      const mutate = jest.fn().mockResolvedValue(ok)
      const onSuccess = jest.fn()
      const build = jest.fn()
      const { result } = await renderHook(() =>
        useForm({
          initial: { name: 'Alice' },
          build,
          mutate,
          onSuccess,
          shortCircuit: state => !state.isDirty
        })
      )

      await act(async () => {
        await result.current.submit()
      })

      expect(build).not.toHaveBeenCalled()
      expect(mutate).not.toHaveBeenCalled()
      expect(onSuccess).toHaveBeenCalledTimes(1)
    })

    it('ignores a second submit while an async onSuccess is pending', async () => {
      let release!: () => void
      const gate = new Promise<void>(resolve => {
        release = resolve
      })
      const onSuccess = jest.fn().mockImplementation(() => gate)
      const { result } = await renderHook(() =>
        useForm({
          initial: { name: 'Alice' },
          build: values => ({ ok: true, data: values }),
          mutate: jest.fn().mockResolvedValue(ok),
          onSuccess,
          shortCircuit: () => true
        })
      )

      let firstCall!: Promise<void>
      let secondCall!: Promise<void>
      await act(() => {
        firstCall = result.current.submit()
        secondCall = result.current.submit()
      })

      await act(async () => {
        release()
        await firstCall
        await secondCall
      })

      expect(onSuccess).toHaveBeenCalledTimes(1)
    })
  })

  describe('re-entry protection', () => {
    it('ignores a second submit while the first is in flight', async () => {
      let release!: () => void
      const gate = new Promise<void>(resolve => {
        release = resolve
      })
      const mutate = jest.fn().mockImplementation(async () => {
        await gate
        return ok
      })

      const { result } = await renderHook(() =>
        useForm({
          initial: { name: 'Alice' },
          build: values => ({ ok: true, data: values }),
          mutate
        })
      )

      let firstCall!: Promise<void>
      let secondCall!: Promise<void>
      await act(() => {
        firstCall = result.current.submit()
        secondCall = result.current.submit()
      })

      await waitFor(() => expect(result.current.isSubmitting).toBe(true))
      expect(mutate).toHaveBeenCalledTimes(1)

      await act(async () => {
        release()
        await firstCall
        await secondCall
      })

      expect(mutate).toHaveBeenCalledTimes(1)
      expect(result.current.isSubmitting).toBe(false)
    })
  })

  describe('bind helpers', () => {
    it('bind.text wires value/onChangeText/isInvalid/errorMessage to a string field', async () => {
      const { result } = await renderHook(() =>
        useForm({
          initial: { name: 'Alice' },
          build: values => ({ ok: true, data: values }),
          mutate: jest.fn().mockResolvedValue(ok)
        })
      )

      const binding = result.current.bind.text('name')
      expect(binding.value).toBe('Alice')
      expect(binding.isInvalid).toBe(false)

      await act(() => binding.onChangeText('Bob'))
      expect(result.current.form.values.name).toBe('Bob')
    })

    it('bind.value wires value/onChange to non-string fields', async () => {
      const initial = new Date('2026-01-01T00:00:00Z')
      const { result } = await renderHook(() =>
        useForm({
          initial: { at: initial },
          build: values => ({ ok: true, data: values }),
          mutate: jest.fn().mockResolvedValue(ok)
        })
      )

      const binding = result.current.bind.value('at')
      expect(binding.value).toEqual(initial)

      const next = new Date('2026-02-01T00:00:00Z')
      await act(() => binding.onChange(next))
      expect(result.current.form.values.at).toEqual(next)
    })
  })

  describe('zod composition', () => {
    it('builds with validateWithZod and propagates field errors on failure', async () => {
      const schema = z.object({
        name: z.string().min(1, { error: 'ENTER_NAME' })
      })
      const mutate = jest.fn().mockResolvedValue(ok)
      const { result } = await renderHook(() =>
        useForm({
          initial: { name: '' },
          build: values => validateWithZod(schema, values),
          mutate
        })
      )

      await act(async () => {
        await result.current.submit()
      })

      expect(mutate).not.toHaveBeenCalled()
      expect(result.current.form.fieldErrors.name).toBe('ENTER_NAME')
    })

    it('builds with validateWithZod and runs mutate with parsed data on success', async () => {
      const schema = z.object({
        name: z.string().min(2)
      })
      const mutate = jest.fn().mockResolvedValue(ok)
      const { result } = await renderHook(() =>
        useForm({
          initial: { name: 'Alice' },
          build: values => validateWithZod(schema, values),
          mutate
        })
      )

      await act(async () => {
        await result.current.submit()
      })

      expect(mutate).toHaveBeenCalledWith({ name: 'Alice' })
    })

    it('routes a root-level refine error into formError, not fieldErrors', async () => {
      const schema = z
        .object({ start: z.number(), end: z.number() })
        .refine(v => v.end > v.start, { error: 'START_BEFORE_END' })
      const mutate = jest.fn().mockResolvedValue(ok)
      const { result } = await renderHook(() =>
        useForm({
          initial: { start: 5, end: 1 },
          build: values => validateWithZod(schema, values),
          mutate
        })
      )

      await act(async () => {
        await result.current.submit()
      })

      expect(mutate).not.toHaveBeenCalled()
      expect(result.current.formError).toBe('START_BEFORE_END')
      expect(result.current.form.fieldErrors).toEqual({})
    })
  })
})
