export type SyncStateKey =
  | 'syncError'
  | 'syncingChanges'
  | 'sessionExpired'
  | 'offline'
  | 'connecting'
  | 'allSynced'

export interface SyncStateInput {
  /** The device's own connectivity, not the state of the sync stream. */
  isOnline: boolean
  connected: boolean
  connecting: boolean
  uploading: boolean
  uploadError: unknown
  downloadError: unknown
  sessionStatus: 'valid' | 'expired' | 'unknown'
}

export interface SyncState {
  key: SyncStateKey
  loading: boolean
}

/**
 * PowerSync reports `connecting` for as long as it keeps retrying, and holds
 * on to an error until a later sync or upload succeeds. An expired session and
 * a lost network explain such an error, so they are checked before it.
 */
export function deriveSyncState(input: SyncStateInput): SyncState {
  if (input.sessionStatus === 'expired' && !input.connected)
    return { key: 'sessionExpired', loading: false }

  if (!input.isOnline && !input.connected)
    return { key: 'offline', loading: false }

  if (input.uploadError || input.downloadError)
    return { key: 'syncError', loading: false }

  if (input.uploading) return { key: 'syncingChanges', loading: true }

  if (input.connected) return { key: 'allSynced', loading: false }

  if (input.connecting) return { key: 'connecting', loading: true }

  return { key: 'offline', loading: false }
}
