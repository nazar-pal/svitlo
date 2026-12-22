import { useRouter } from 'expo-router'

import { useDiscardGuard } from './use-discard-guard'
import { useForm, type UseFormOptions } from './use-form'

/**
 * `useForm` for a form shown in its own sheet: closes the sheet once saved and
 * confirms before unsaved changes are thrown away.
 */
export function useSheetForm<TValues extends Record<string, unknown>, TInput>(
  options: Omit<UseFormOptions<TValues, TInput>, 'onSuccess'>
) {
  const router = useRouter()
  const formApi = useForm({ ...options, onSuccess: closeSheet })
  const liftDiscardGuard = useDiscardGuard(formApi.form.isDirty)

  function closeSheet() {
    liftDiscardGuard()
    router.back()
  }

  return { ...formApi, liftDiscardGuard }
}
