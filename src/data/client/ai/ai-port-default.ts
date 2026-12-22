import * as Network from 'expo-network'
import { Alert as RNAlert } from 'react-native'

import { rpcClient } from '@/data/client/rpc-client'
import { t } from '@/lib/i18n'
import { storage } from '@/lib/storage'

import type { AIPort } from './ai-port'

export function defaultAIPort(userId: string): AIPort {
  // Per user, so that one person's consent does not cover the next one to sign
  // in on the same device.
  const consentKey = `ai-consent-google-gemini:${userId}`

  return {
    async checkConnectivity() {
      const state = await Network.getNetworkStateAsync()
      return Boolean(state.isConnected && state.isInternetReachable)
    },
    hasConsent() {
      return storage.contains(consentKey)
    },
    rememberConsent() {
      storage.set(consentKey, true)
    },
    async requestPlan(req, signal) {
      return rpcClient.ai.suggestMaintenancePlan(req, { signal })
    },
    alertPrompt(copy) {
      return new Promise<boolean>(resolve => {
        RNAlert.alert(copy.title, copy.message, [
          {
            text: copy.cancelLabel,
            style: 'cancel',
            onPress: () => resolve(false)
          },
          { text: copy.confirmLabel, onPress: () => resolve(true) }
        ])
      })
    },
    alertError(copy) {
      return new Promise<void>(resolve => {
        RNAlert.alert(copy.title, copy.message, [
          { text: t('common.ok'), onPress: () => resolve() }
        ])
      })
    },
    sleep(ms, signal) {
      return new Promise<void>((resolve, reject) => {
        const id = setTimeout(resolve, ms)
        signal.addEventListener('abort', () => {
          clearTimeout(id)
          reject(new Error('Aborted'))
        })
      })
    }
  }
}
