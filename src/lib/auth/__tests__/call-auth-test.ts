import { setLocaleChoice } from '@/lib/i18n'

import { callAuth } from '../call-auth'

beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => {}))
afterEach(() => setLocaleChoice('auto'))

const refuse = (error: { code?: string; message?: string; status: number }) =>
  callAuth(async () => ({ data: null, error }))

describe('callAuth', () => {
  it('returns the data on success', async () => {
    await expect(
      callAuth(async () => ({ data: 'value', error: null }))
    ).resolves.toEqual({ ok: true, data: 'value' })
  })

  it('turns an unreachable server into a message instead of rejecting', async () => {
    await expect(
      callAuth(() => Promise.reject(new TypeError('Network request failed')))
    ).resolves.toMatchObject({
      ok: false,
      message: expect.stringContaining("Couldn't reach the server")
    })
  })

  it('explains an email that belongs to an unlinked account', async () => {
    await expect(
      refuse({ status: 401, code: 'OAUTH_LINK_ERROR' })
    ).resolves.toMatchObject({
      message: expect.stringContaining('already exists')
    })
  })

  it('explains rate limiting', async () => {
    await expect(refuse({ status: 429 })).resolves.toMatchObject({
      message: expect.stringContaining('Too many attempts')
    })
  })

  it('never shows the English server text to Ukrainian users', async () => {
    setLocaleChoice('uk')
    const result = await refuse({ status: 401, message: 'Invalid password' })

    expect(result).toMatchObject({ serverMessage: 'Invalid password' })
    expect(result).toMatchObject({
      message: expect.not.stringContaining('Invalid')
    })
  })
})
