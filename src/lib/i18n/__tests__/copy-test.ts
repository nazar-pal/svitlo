import { z } from 'zod'

import { setLocaleChoice, t } from '..'
import { en } from '../en'
import { uk } from '../uk'

const UK_PLURAL_SUFFIXES = ['_one', '_few', '_many', '_other']

function flatKeys(resource: Record<string, Record<string, string>>) {
  return Object.entries(resource).flatMap(([section, entries]) =>
    Object.keys(entries).map(key => `${section}.${key}`)
  )
}

const pluralKeys = flatKeys(en)
  .filter(key => key.endsWith('_other'))
  .map(key => key.replace(/_other$/, ''))

describe('Ukrainian plurals', () => {
  afterEach(() => setLocaleChoice('auto'))

  it.each(pluralKeys)('%s has every Ukrainian form', key => {
    const ukKeys = flatKeys(uk)
    for (const suffix of UK_PLURAL_SUFFIXES)
      expect(ukKeys).toContain(`${key}${suffix}`)
  })

  // `one` covers 1, 21, 101 and so on, so no form may spell out its number.
  it.each(pluralKeys)('%s shows the actual count', key => {
    setLocaleChoice('uk')
    for (const count of [1, 2, 5, 11, 21, 101])
      expect(t(key as 'signOut.unsyncedDesc', { count })).toMatch(
        new RegExp(`(^|\\D)${count}(\\D|$)`)
      )
  })
})

describe('copy', () => {
  afterEach(() => setLocaleChoice('auto'))

  it('has the same keys in both languages', () => {
    const withoutUkOnlyForms = flatKeys(uk).filter(
      key => !/_(few|many)$/.test(key)
    )
    expect(withoutUkOnlyForms.sort()).toEqual(flatKeys(en).sort())
  })

  it.each([en, uk])('uses email examples the forms would accept', copy => {
    expect(z.email().safeParse(copy.auth.emailPlaceholder).success).toBe(true)
    expect(
      z.email().safeParse(copy.organization.emailPlaceholder).success
    ).toBe(true)
  })

  it('declines the privacy policy link in the Ukrainian sentence', () => {
    setLocaleChoice('uk')
    expect(`${t('auth.agreeToPolicy')} ${t('auth.privacyPolicyLink')}`).toBe(
      'Продовжуючи, ви погоджуєтесь з Політикою конфіденційності'
    )
  })

  it.each([
    { copy: en, promise: /remind|alert|warned|never miss/i },
    { copy: uk, promise: /нагадуван|сповіщен|отримуйте попередження/i }
  ])(
    'does not promise notifications on the landing page',
    ({ copy, promise }) => {
      expect(Object.values(copy.landing).join('\n')).not.toMatch(promise)
    }
  )
})
