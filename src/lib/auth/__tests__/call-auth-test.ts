import { setLocaleChoice } from '@/lib/i18n'

import { callAuth } from '../call-auth'

beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => {}))
afterEach(() => setLocaleChoice('auto'))

const refuse = (error: { code?: string; message?: string; status: number }) =>
  callAuth(async () => ({ data: null, error }))

describe('callAuth', () => {
  it('returns the data on success', async () => {
    await expect(
      callAuth(async () => ({ data: { id: '1' }, error: null }))
    ).resolves.toEqual({ ok: true, data: { id: '1' } })
  })

  it('treats the HTML page of a redirected failure as a failure', async () => {
    await expect(
      callAuth(async () => ({ data: '<!DOCTYPE html>', error: null }))
    ).resolves.toMatchObject({
      ok: false,
      message: expect.stringContaining('Something went wrong')
    })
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
      refuse({
        status: 401,
        code: 'OAUTH_LINK_ERROR',
        message: 'account not linked'
      })
    ).resolves.toMatchObject({
      message: expect.stringContaining('already exists')
    })
  })

  it('does not blame the email when the server could not save the account', async () => {
    await expect(
      refuse({
        status: 401,
        code: 'OAUTH_LINK_ERROR',
        message: 'unable to create user'
      })
    ).resolves.toMatchObject({
      message: expect.stringContaining('Something went wrong')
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
