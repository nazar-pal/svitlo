import { z } from 'zod'

import { deleteAccount } from '@/data/server/account/delete-account'
import { revokeAppleAuthorization } from '@/data/server/account/revoke-apple-authorization'
import { describeServerError } from '@/data/server/describe-server-error'

import { protectedProcedure } from '../orpc'

const deleteAccountInput = z.object({
  apple: z
    .object({
      authorizationCode: z.string().min(1).max(2048),
      clientId: z.string().min(1).max(200)
    })
    .optional()
})

export const userRouter = {
  me: protectedProcedure.handler(({ context }) => ({
    user: context.session.user,
    session: {
      id: context.session.session.id,
      expiresAt: context.session.session.expiresAt
    }
  })),

  deleteAccount: protectedProcedure
    .input(deleteAccountInput)
    .handler(async ({ context, input }) => {
      await deleteAccount(context.db, context.session.user.id)

      // The account is gone at this point, so a revocation problem must not
      // make the deletion look failed.
      if (input.apple)
        try {
          const revoked = await revokeAppleAuthorization(input.apple)
          if (!revoked)
            console.warn(
              '[deleteAccount] Apple token revocation skipped: no Apple key configured'
            )
        } catch (error) {
          console.error(
            '[deleteAccount] Apple token revocation failed:',
            describeServerError(error)
          )
        }

      return { ok: true as const }
    })
}
