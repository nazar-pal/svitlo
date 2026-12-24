jest.mock('../auth-client', () => ({ authClient: { getCookie: jest.fn() } }))

import { authClient } from '../auth-client'
import { defaultSessionRuntime } from '../session-runtime-default'

it.each([
  ['', false],
  ['better-auth.session_token=abc', true]
])('hasStoredSession with the cookie %p is %p', async (cookie, stored) => {
  jest.mocked(authClient.getCookie).mockResolvedValue(cookie)

  await expect(defaultSessionRuntime.hasStoredSession()).resolves.toBe(stored)
})
