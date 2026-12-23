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
  pendingChanges: number
  uploadError: unknown
  downloadError: unknown
  sessionStatus: 'valid' | 'expired' | 'unknown'
}

export interface SyncState {
  key: SyncStateKey
  loading: boolean
}

/**
 * PowerSync holds on to a download error until a later sync completes, and to an
 * upload error until a later upload succeeds. An expired session and a lost
 * network explain such an error, so they are checked before it.
 *
 * The request that follows the last upload also reports its failure as an upload
 * error, and its successful retry does not clear it. An upload error therefore
 * only counts while there are changes to upload.
 */
export function deriveSyncState(input: SyncStateInput): SyncState {
  if (input.sessionStatus === 'expired' && !input.connected)
    return { key: 'sessionExpired', loading: false }

  if (!input.isOnline && !input.connected)
    return { key: 'offline', loading: false }

  const isUploadFailing = input.uploadError && input.pendingChanges > 0
  if (isUploadFailing || input.downloadError)
    return { key: 'syncError', loading: false }

  if (input.uploading) return { key: 'syncingChanges', loading: true }

  if (input.connected) return { key: 'allSynced', loading: false }

  if (input.connecting) return { key: 'connecting', loading: true }

  return { key: 'offline', loading: false }
}
