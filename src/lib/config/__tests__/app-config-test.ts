import appConfig from '../../../../app.config'

describe('iOS privacy manifest', () => {
  it('declares the account and user content data as linked, not tracked', () => {
    const { ios } = appConfig({
      config: {},
      projectRoot: '',
      staticConfigPath: null,
      packageJsonPath: null
    })
    const dataTypes = ios?.privacyManifests?.NSPrivacyCollectedDataTypes ?? []

    expect(ios?.privacyManifests?.NSPrivacyTracking).toBe(false)
    expect(dataTypes.map(type => type.NSPrivacyCollectedDataType)).toEqual(
      expect.arrayContaining([
        'NSPrivacyCollectedDataTypeName',
        'NSPrivacyCollectedDataTypeEmailAddress',
        'NSPrivacyCollectedDataTypeUserID',
        'NSPrivacyCollectedDataTypeOtherUserContent'
      ])
    )
    for (const type of dataTypes) {
      expect(type.NSPrivacyCollectedDataTypeLinked).toBe(true)
      expect(type.NSPrivacyCollectedDataTypeTracking).toBe(false)
    }
  })
})
