import type { PowerSyncBackendConnector } from '@powersync/react-native'
import { reloadAppAsync } from 'expo'

import { createPowerSyncConnector } from '@/lib/powersync/connector'
import { powersync } from '@/lib/powersync/database'
import type { SyncOutbox } from '@/lib/powersync/sync-outbox'

export interface PowerSyncRuntime {
  init(): Promise<void>
  connect(): void
  disconnect(): void
  /** Whether the open database holds synced data or changes to upload. */
  hasLocalData(): Promise<boolean>
  restartApp(): void
}

interface DefaultRuntimeOptions {
  onAuthExpired: () => void
  outbox: SyncOutbox
}

// Ports-and-adapters layer around the PowerSync singleton. The coordinator
// calls these methods; tests inject a controllable fake.
export function createDefaultPowerSyncRuntime(
  opts: DefaultRuntimeOptions
): PowerSyncRuntime {
  let connector: PowerSyncBackendConnector | null = null
  let connected = false
  let listenerRegistered = false

  function disconnectIfConnected() {
    if (!connected) return
    powersync.disconnect()
    connector = null
    connected = false
  }

  return {
    async init() {
      if (!listenerRegistered) {
        // TODO: Report these errors to Sentry when it's set up instead of console.error
        // An error stays in the status until the next success, so log it once.
        let lastDownloadError: Error | undefined
        let lastUploadError: Error | undefined
        powersync.registerListener({
          statusChanged: status => {
            if (
              status.downloadError &&
              status.downloadError !== lastDownloadError
            )
              console.error('[powersync] Download error', {
                error: status.downloadError,
                lastSyncedAt: status.lastSyncedAt,
                connected: status.connected
              })
            if (status.uploadError && status.uploadError !== lastUploadError)
              console.error('[powersync] Upload error', {
                error: status.uploadError,
                lastSyncedAt: status.lastSyncedAt,
                connected: status.connected
              })
            lastDownloadError = status.downloadError
            lastUploadError = status.uploadError
          }
        })
        listenerRegistered = true
      }
      await powersync.init()
    },
    connect() {
      if (connected) return
      connector = createPowerSyncConnector({
        onAuthExpired: opts.onAuthExpired,
        outbox: opts.outbox
      })
      // connect() is fire-and-forget per PowerSync docs
      powersync.connect(connector)
      connected = true
    },
    disconnect() {
      disconnectIfConnected()
    },
    async hasLocalData() {
      if (powersync.currentStatus.hasSynced) return true
      const [{ count }] = await powersync.getAll<{ count: number }>(
        'SELECT COUNT(*) as count FROM ps_crud'
      )
      return count > 0
    },
    restartApp() {
      void reloadAppAsync('Retry opening the local database')
    }
  }
}
