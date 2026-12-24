import { usePreventRemove } from 'expo-router'
import { useState } from 'react'

import { confirmDestructive } from '@/lib/alerts/confirm-destructive'
import { t } from '@/lib/i18n'

/**
 * Asks before a screen with unsaved changes is closed, whether by its close
 * button or by swiping the sheet down. Returns a function that lifts the guard;
 * call it right before navigating away on purpose (after a save or a delete).
 */
export function useDiscardGuard(hasUnsavedChanges: boolean): () => void {
  const [isLifted, setIsLifted] = useState(false)

  const disablePrevention = usePreventRemove(
    hasUnsavedChanges && !isLifted,
    ({ repeat }) =>
      confirmDestructive(
        t('common.discardChanges'),
        t('common.discardChangesDesc'),
        {
          confirmLabel: t('common.discard'),
          onConfirm: () => {
            setIsLifted(true)
            repeat()
          }
        }
      )
  )

  return () => {
    setIsLifted(true)
    disablePrevention()
  }
}
