import { useState } from 'react'
import { Alert } from 'react-native'

import { confirmDestructive } from '@/lib/alerts'
import { useSingleFlight } from '@/lib/hooks/use-single-flight'
import { useTranslation } from '@/lib/i18n'

import { requestAccountDeletion } from './request-account-deletion'
import { useAuthSession } from './session'
import { useSessionRuntime } from './session-runtime'

export function useDeleteAccount() {
  const { t } = useTranslation()
  const { status, discardLocalAccount } = useAuthSession()
  const runtime = useSessionRuntime()
  const { run } = useSingleFlight()
  const [isDeleting, setIsDeleting] = useState(false)

  function confirmDeletion(): Promise<boolean> {
    return new Promise(resolve => {
      confirmDestructive(t('account.deleteTitle'), t('account.deleteDesc'), {
        confirmLabel: t('account.delete'),
        onConfirm: () => resolve(true),
        onCancel: () => resolve(false)
      })
    })
  }

  async function deleteAccount() {
    if (!(await runtime.isOnline())) {
      Alert.alert(t('account.delete'), t('account.deleteOffline'))
      return
    }
    if (status === 'expired') {
      Alert.alert(t('account.delete'), t('account.deleteSignInFirst'))
      return
    }
    if (!(await confirmDeletion())) return

    setIsDeleting(true)
    const outcome = await requestAccountDeletion()
    if (outcome === 'failed')
      Alert.alert(t('common.error'), t('account.deleteFailed'))
    if (outcome === 'deleted') await discardLocalAccount()
    setIsDeleting(false)
  }

  return { deleteAccount: () => void run(deleteAccount), isDeleting }
}
