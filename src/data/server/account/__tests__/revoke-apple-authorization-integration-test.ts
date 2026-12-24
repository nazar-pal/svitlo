import {
  decodeJwt,
  decodeProtectedHeader,
  exportPKCS8,
  generateKeyPair
} from 'jose'

jest.mock('@/env', () => ({ env: {} }))

import { env } from '@/env'

import { revokeAppleAuthorization } from '../revoke-apple-authorization'

const authorization = {
  authorizationCode: 'one-time-code',
  clientId: 'com.devnazar.svitlo.preview'
}

let fetchMock: jest.SpyInstance

beforeEach(async () => {
  const { privateKey } = await generateKeyPair('ES256', { extractable: true })
  Object.assign(env, {
    APPLE_TEAM_ID: 'TEAM',
    APPLE_KEY_ID: 'KEY',
    // The way a multi-line key usually ends up in a hosting dashboard.
    APPLE_PRIVATE_KEY: (await exportPKCS8(privateKey)).replaceAll('\n', '\\n')
  })
  fetchMock = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () => Response.json({ refresh_token: 'refresh' }))
})
afterEach(() => jest.restoreAllMocks())

const formOf = (call: number) =>
  Object.fromEntries(new URLSearchParams(fetchMock.mock.calls[call][1].body))

describe('revokeAppleAuthorization', () => {
  it('exchanges the code and revokes the token it gets back', async () => {
    await expect(revokeAppleAuthorization(authorization)).resolves.toBe(true)

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://appleid.apple.com/auth/token',
      'https://appleid.apple.com/auth/revoke'
    ])
    const exchange = formOf(0)
    expect(exchange).toMatchObject({
      grant_type: 'authorization_code',
      code: 'one-time-code',
      client_id: authorization.clientId
    })
    expect(decodeProtectedHeader(exchange.client_secret)).toEqual({
      alg: 'ES256',
      kid: 'KEY'
    })
    expect(decodeJwt(exchange.client_secret)).toMatchObject({
      iss: 'TEAM',
      sub: authorization.clientId,
      aud: 'https://appleid.apple.com'
    })
    expect(formOf(1)).toMatchObject({
      token: 'refresh',
      token_type_hint: 'refresh_token'
    })
  })

  it('does not contact Apple without a configured key', async () => {
    Object.assign(env, { APPLE_PRIVATE_KEY: undefined })

    await expect(revokeAppleAuthorization(authorization)).resolves.toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects a client id that is not one of the app variants', async () => {
    await expect(
      revokeAppleAuthorization({ ...authorization, clientId: 'com.evil.app' })
    ).rejects.toThrow('Unknown Apple client id')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('fails when Apple refuses the code', async () => {
    fetchMock.mockImplementation(async () =>
      Response.json({ error: 'invalid_grant' }, { status: 400 })
    )

    await expect(revokeAppleAuthorization(authorization)).rejects.toThrow('400')
  })

  it('authenticates both requests with a secret that expires', async () => {
    await revokeAppleAuthorization(authorization)

    const { client_id, client_secret } = formOf(0)
    expect(formOf(1)).toMatchObject({ client_id, client_secret })
    const { iat, exp } = decodeJwt(client_secret)
    expect(exp! - iat!).toBe(300)
  })

  it('fails when Apple refuses the revocation', async () => {
    fetchMock.mockImplementation(async url =>
      String(url).endsWith('/auth/revoke')
        ? Response.json({ error: 'invalid_client' }, { status: 400 })
        : Response.json({ refresh_token: 'refresh' })
    )

    await expect(revokeAppleAuthorization(authorization)).rejects.toThrow(
      'Apple /auth/revoke returned 400'
    )
  })
})
