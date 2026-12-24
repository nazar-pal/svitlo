import { z } from 'zod'

import { setLocaleChoice, t } from '..'
import { en } from '../en'
import { uk } from '../uk'

const pluralKeys = Object.entries(en).flatMap(([section, entries]) =>
  Object.keys(entries)
    .filter(key => key.endsWith('_other'))
    .map(key => `${section}.${key.replace(/_other$/, '')}`)
)

describe('Ukrainian plurals', () => {
  afterEach(() => setLocaleChoice('auto'))

  // `one` covers 1, 21, 101 and so on, so no form may spell out its number.
  it.each(pluralKeys)('%s shows the actual count', key => {
    setLocaleChoice('uk')
    for (const count of [1, 2, 5, 11, 21, 101])
      expect(t(key as 'signOut.unsyncedDesc', { count })).toMatch(
        new RegExp(`(^|\\D)${count}(\\D|$)`)
      )
  })

  it.each([
    [1, '1 нове запрошення'],
    [2, '2 нові запрошення'],
    [5, '5 нових запрошень'],
    [11, '11 нових запрошень'],
    [21, '21 нове запрошення']
  ])('picks the form for %s', (count, text) => {
    setLocaleChoice('uk')
    expect(t('invitations.new', { count })).toBe(text)
  })
})

describe('copy', () => {
  afterEach(() => setLocaleChoice('auto'))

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

  it('keeps Ukrainian units beside their numbers', () => {
    const copy = Object.values(uk).flatMap(section => Object.values(section))
    expect(copy.filter(text => /\}\} (год|хв|д[ен])/.test(text))).toEqual([])
  })

  it.each([
    { copy: en, session: /session/i },
    { copy: uk, session: /сесі/i }
  ])('calls a generator run a run, not a session', ({ copy, session }) => {
    const { home, activity, generator, errors } = copy
    const texts = [home, activity, generator, errors].flatMap(section =>
      Object.values(section)
    )
    expect(texts.filter(text => session.test(text))).toEqual([])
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
