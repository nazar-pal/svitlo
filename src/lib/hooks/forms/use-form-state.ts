import { useState } from 'react'

export type FieldErrors = Partial<Record<string, string>>

export interface FormState<T extends Record<string, unknown>> {
  values: T
  isDirty: boolean
  set: <K extends keyof T & string>(name: K, value: T[K]) => void
  patch: (partial: Partial<T>) => void
  reset: (next?: T) => void
  fieldErrors: FieldErrors
  setFieldErrors: (errors: FieldErrors) => void
  clearFieldError: (name: keyof T & string) => void
}

function isSameValue(a: unknown, b: unknown): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime()
  return Object.is(a, b)
}

function shallowEqual<T extends Record<string, unknown>>(a: T, b: T): boolean {
  if (a === b) return true
  const aKeys = Object.keys(a)
  const bKeys = Object.keys(b)
  if (aKeys.length !== bKeys.length) return false
  return aKeys.every(key => isSameValue(a[key], b[key]))
}

function withEditsKept<T extends Record<string, unknown>>(
  values: T,
  pristine: T,
  next: T
): T {
  const edits = Object.entries(values).filter(
    ([key, value]) => !isSameValue(value, pristine[key])
  )
  return { ...next, ...Object.fromEntries(edits) }
}

export function useFormState<T extends Record<string, unknown>>(
  initial: T
): FormState<T> {
  const [values, setValues] = useState<T>(initial)
  const [fieldErrors, setFieldErrorsState] = useState<FieldErrors>({})
  const [pristine, setPristine] = useState<T>(initial)
  const [lastInitial, setLastInitial] = useState<T>(initial)

  // Re-seed when the caller passes a structurally different `initial` (entity
  // loaded async, or changed by a sync while the form is open). Fields the user
  // has edited keep their value, and only the errors of fields whose value the
  // re-seed changes are dropped. Compared against the previously seen initial
  // — not against pristine — so a manual reset(next) is not clobbered when the
  // parent re-renders with the same initial. Compared structurally so callers may pass
  // fresh literals each render without triggering an infinite re-seed loop.
  // This is the React-recommended pattern for derived state — see
  // https://react.dev/reference/react/useState#storing-information-from-previous-renders.
  if (!shallowEqual(initial, lastInitial)) {
    setLastInitial(initial)
    setPristine(initial)
    const reseeded = withEditsKept(values, pristine, initial)
    setValues(reseeded)
    setFieldErrorsState(
      Object.fromEntries(
        Object.entries(fieldErrors).filter(([key]) =>
          isSameValue(reseeded[key], values[key])
        )
      )
    )
  }

  function set<K extends keyof T & string>(name: K, value: T[K]) {
    setValues(prev => ({ ...prev, [name]: value }))
    if (fieldErrors[name])
      setFieldErrorsState(prev => {
        const { [name]: _, ...rest } = prev
        return rest as FieldErrors
      })
  }

  function patch(partial: Partial<T>) {
    setValues(prev => ({ ...prev, ...partial }))
  }

  function reset(next?: T) {
    const target = next ?? pristine
    setPristine(target)
    setValues(target)
    setFieldErrorsState({})
  }

  function setFieldErrors(errors: FieldErrors) {
    setFieldErrorsState(errors)
  }

  function clearFieldError(name: keyof T & string) {
    setFieldErrorsState(prev => {
      if (!prev[name]) return prev
      const { [name]: _, ...rest } = prev
      return rest as FieldErrors
    })
  }

  const isDirty = !shallowEqual(values, pristine)

  return {
    values,
    isDirty,
    set,
    patch,
    reset,
    fieldErrors,
    setFieldErrors,
    clearFieldError
  }
}
