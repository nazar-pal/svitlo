import * as Updates from 'expo-updates'
import { useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import { useToast } from 'heroui-native'

import { t } from '@/lib/i18n'

export function UpdateChecker() {
  const { toast } = useToast()
  const toastShownRef = useRef(false)
  const { isUpdatePending, currentlyRunning, downloadedUpdate } =
    Updates.useUpdates()

  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return

    let isChecking = false
    let downloadedId: string | undefined

    // Runs only on launch and on return to the foreground. Reacting to the
    // state from useUpdates() instead would loop: the update stays "available"
    // after a download succeeds or fails.
    async function downloadNewUpdate() {
      if (isChecking) return
      isChecking = true
      try {
        const check = await Updates.checkForUpdateAsync()
        if (!check.isAvailable && !check.isRollBackToEmbedded) return
        if (check.manifest && check.manifest.id === downloadedId) return
        await Updates.fetchUpdateAsync()
        downloadedId = check.manifest?.id
      } catch (error) {
        console.warn('[updates] could not download an update', error)
      } finally {
        isChecking = false
      }
    }

    void downloadNewUpdate()
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void downloadNewUpdate()
    })
    return () => subscription.remove()
  }, [])

  useEffect(() => {
    if (!isUpdatePending || toastShownRef.current) return
    // After reloadAsync() the native state machine may still report the
    // previously downloaded update as "pending" before it settles. Skip the
    // toast when the downloaded update is already the one we're running.
    if (
      !downloadedUpdate?.updateId ||
      downloadedUpdate.updateId === currentlyRunning.updateId
    )
      return
    toastShownRef.current = true
    toast.show({
      variant: 'accent',
      placement: 'bottom',
      label: t('update.available'),
      description: t('update.restartDesc'),
      actionLabel: t('update.restart'),
      duration: 'persistent',
      onActionPress: ({ hide }) => {
        hide()
        Updates.reloadAsync().catch(console.warn)
      }
    })
  }, [isUpdatePending, downloadedUpdate, currentlyRunning, toast])

  return null
}
