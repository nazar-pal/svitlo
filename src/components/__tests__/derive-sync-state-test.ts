import { type SyncStateInput, deriveSyncState } from '../derive-sync-state'

function makeInput(overrides?: Partial<SyncStateInput>): SyncStateInput {
  return {
    isOnline: true,
    connected: true,
    connecting: false,
    uploading: false,
    uploadError: null,
    downloadError: null,
    sessionStatus: 'valid',
    ...overrides
  }
}

describe('deriveSyncState', () => {
  describe('individual states', () => {
    it('returns syncError on uploadError', () => {
      expect(
        deriveSyncState(makeInput({ uploadError: new Error('fail') }))
      ).toEqual({ key: 'syncError', loading: false })
    })

    it('returns syncError on downloadError', () => {
      expect(
        deriveSyncState(makeInput({ downloadError: new Error('fail') }))
      ).toEqual({ key: 'syncError', loading: false })
    })

    it('returns syncingChanges when uploading', () => {
      expect(deriveSyncState(makeInput({ uploading: true }))).toEqual({
        key: 'syncingChanges',
        loading: true
      })
    })

    it('returns sessionExpired when expired and disconnected', () => {
      expect(
        deriveSyncState(
          makeInput({ sessionStatus: 'expired', connected: false })
        )
      ).toEqual({ key: 'sessionExpired', loading: false })
    })

    it('returns offline when not connected and not connecting', () => {
      expect(
        deriveSyncState(makeInput({ connected: false, connecting: false }))
      ).toEqual({ key: 'offline', loading: false })
    })

    it('returns connecting when connecting but not connected', () => {
      expect(
        deriveSyncState(makeInput({ connected: false, connecting: true }))
      ).toEqual({ key: 'connecting', loading: true })
    })

    it('returns allSynced by default', () => {
      expect(deriveSyncState(makeInput())).toEqual({
        key: 'allSynced',
        loading: false
      })
    })

    it('does not return sessionExpired when status is unknown', () => {
      expect(
        deriveSyncState(
          makeInput({ sessionStatus: 'unknown', connected: false })
        ).key
      ).toBe('offline')
    })
  })

  describe('priority trumping (concurrent states)', () => {
    // The SDK keeps `connecting` and the last error for as long as it retries.
    it('offline wins over the download error a lost network leaves behind', () => {
      expect(
        deriveSyncState(
          makeInput({
            isOnline: false,
            connected: false,
            connecting: true,
            downloadError: new Error('Network request failed')
          })
        )
      ).toEqual({ key: 'offline', loading: false })
    })

    it('sessionExpired wins over the error left by the rejected token', () => {
      expect(
        deriveSyncState(
          makeInput({
            connected: false,
            sessionStatus: 'expired',
            downloadError: new Error('401')
          })
        ).key
      ).toBe('sessionExpired')
    })

    it('still reports an error while online and failing to connect', () => {
      expect(
        deriveSyncState(
          makeInput({
            connected: false,
            connecting: true,
            downloadError: new Error('500')
          })
        ).key
      ).toBe('syncError')
    })

    it('upload error wins over uploading', () => {
      expect(
        deriveSyncState(
          makeInput({ uploadError: new Error('x'), uploading: true })
        ).key
      ).toBe('syncError')
    })

    it('sessionExpired wins over offline', () => {
      expect(
        deriveSyncState(
          makeInput({
            sessionStatus: 'expired',
            isOnline: false,
            connected: false,
            connecting: false
          })
        ).key
      ).toBe('sessionExpired')
    })

    it('sessionExpired wins over connecting', () => {
      expect(
        deriveSyncState(
          makeInput({
            sessionStatus: 'expired',
            connected: false,
            connecting: true
          })
        ).key
      ).toBe('sessionExpired')
    })
  })
})
