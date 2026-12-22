import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { powersyncRouter } from '../index'

const mockSetProtectedHeader = jest.fn()

jest.mock('@/env', () => ({
  env: {
    POWERSYNC_PRIVATE_KEY: 'test-powersync-private-key-at-least-32-chars',
    POWERSYNC_URL: 'https://powersync.example.test'
  }
}))
jest.mock('jose', () => ({
  SignJWT: class {
    setProtectedHeader(header: unknown) {
      mockSetProtectedHeader(header)
      return this
    }
    setAudience() {
      return this
    }
    async sign() {
      return 'token'
    }
  }
}))
jest.mock('@orpc/server', () => ({ ORPCError: class extends Error {} }))
jest.mock('../../../orpc', () => {
  const procedure = {
    input: () => procedure,
    handler: (fn: unknown) => fn
  }
  return { protectedProcedure: procedure }
})

const issueToken = powersyncRouter.token as unknown as (args: {
  context: unknown
}) => Promise<unknown>

// PowerSync rejects every token whose key id it does not know.
it('signs tokens with the key id declared in powersync/service.yaml', async () => {
  const serviceConfig = readFileSync(
    join(__dirname, '../../../../../../../powersync/service.yaml'),
    'utf8'
  )
  const [, declaredKeyId] = serviceConfig.match(/^\s*kid: (\S+)$/m) ?? []

  await issueToken({ context: { session: { user: { id: 'user-1' } } } })

  expect(mockSetProtectedHeader).toHaveBeenCalledWith(
    expect.objectContaining({ alg: 'HS256', kid: declaredKeyId })
  )
})
