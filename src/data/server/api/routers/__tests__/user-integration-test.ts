jest.mock('../../orpc', () => {
  const procedure = {
    input: () => procedure,
    handler: (fn: unknown) => fn
  }
  return { protectedProcedure: procedure }
})
jest.mock('@/data/server/account/delete-account', () => ({
  deleteAccount: jest.fn(async () => {})
}))
jest.mock('@/data/server/account/revoke-apple-authorization', () => ({
  revokeAppleAuthorization: jest.fn()
}))

import { deleteAccount } from '@/data/server/account/delete-account'
import { revokeAppleAuthorization } from '@/data/server/account/revoke-apple-authorization'

import { userRouter } from '../user'

const deleteAccountMock = jest.mocked(deleteAccount)
const revokeMock = jest.mocked(revokeAppleAuthorization)

// The shimmed builder returns the raw handler; cast to its call signature.
const deleteAccountHandler = userRouter.deleteAccount as unknown as (args: {
  context: { db: string; session: { user: { id: string } } }
  input: { apple?: { authorizationCode: string; clientId: string } }
}) => Promise<{ ok: true }>

const context = { db: 'db', session: { user: { id: 'user-1' } } }
const apple = { authorizationCode: 'code', clientId: 'com.devnazar.svitlo' }

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(console, 'warn').mockImplementation(() => {})
  jest.spyOn(console, 'error').mockImplementation(() => {})
})
afterAll(() => jest.restoreAllMocks())

describe('user.deleteAccount', () => {
  it('deletes only the caller and revokes their Apple authorization', async () => {
    revokeMock.mockResolvedValue(true)

    await expect(
      deleteAccountHandler({ context, input: { apple } })
    ).resolves.toEqual({ ok: true })

    expect(deleteAccountMock).toHaveBeenCalledWith('db', 'user-1')
    expect(revokeMock).toHaveBeenCalledWith(apple)
  })

  it('succeeds and says so in the log when no Apple key is configured', async () => {
    revokeMock.mockResolvedValue(false)

    await expect(
      deleteAccountHandler({ context, input: { apple } })
    ).resolves.toEqual({ ok: true })
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining('revocation skipped')
    )
  })

  it('succeeds when Apple refuses the revocation', async () => {
    revokeMock.mockRejectedValue(new Error('invalid_grant'))

    await expect(
      deleteAccountHandler({ context, input: { apple } })
    ).resolves.toEqual({ ok: true })
  })

  it('does not revoke anything when the deletion itself fails', async () => {
    deleteAccountMock.mockRejectedValueOnce(new Error('database is down'))

    await expect(
      deleteAccountHandler({ context, input: { apple } })
    ).rejects.toThrow('database is down')
    expect(revokeMock).not.toHaveBeenCalled()
  })
})
