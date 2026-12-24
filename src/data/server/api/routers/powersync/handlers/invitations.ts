import { eq } from 'drizzle-orm'

import { invitations, user } from '@/data/server/db-schema'
import { canClaimInvitations } from '@/data/server/invitations/can-claim'

import { replayShieldNotFound } from './replay'
import { transformSyncRow } from '../transform'
import { fail, ok, type Insert, type TableHandler } from './types'

export const handleInvitations: TableHandler = async ctx => {
  const { db, userId, userEmail, op, id, data } = ctx
  const checks = ctx.checks.invitations

  if (op === 'insert') {
    const values = transformSyncRow(invitations, data)
    const orgId = values.organizationId as string
    if (typeof values.inviteeEmail !== 'string')
      return fail('Invalid invitee_email')
    const inviteeEmail = values.inviteeEmail.trim().toLowerCase()

    const result = await checks.createInvitation({
      callerUserId: userId,
      organizationId: orgId,
      inviteeEmail
    })
    // Replay path: the invitation is still pending, or was accepted before
    // the client saw the ack.
    if (
      !result.ok &&
      (result.code === 'INVITATION_ALREADY_SENT' ||
        result.code === 'ALREADY_MEMBER')
    )
      return ok
    if (!result.ok) return fail(result.code)

    await db
      .insert(invitations)
      .values({
        ...values,
        id,
        inviteeEmail,
        // Syncs to the inviter, who must not learn which emails have an account.
        inviteeUserId: null,
        invitedByUserId: userId
      } as Insert<typeof invitations>)
      .onConflictDoNothing()
    return ok
  }

  if (op === 'delete') {
    // Server accepts a delete from either an admin (cancel) or the invitee
    // (decline). Try cancel first — on any non-NOT_FOUND failure, fall back
    // to the decline path. Both branches ultimately DELETE the same row,
    // so whichever check approves is enough.
    const cancel = replayShieldNotFound(
      await checks.cancelInvitation({
        callerUserId: userId,
        invitationId: id
      }),
      'INVITATION_NOT_FOUND'
    )
    if (cancel.status === 'ok') {
      await db.delete(invitations).where(eq(invitations.id, id))
      return ok
    }
    // Replay path: row already gone, sync queue should advance silently.
    if (cancel.result.ok) return cancel.result

    // The row may also disappear between the two checks.
    const decline = replayShieldNotFound(
      await checks.declineInvitation({ userEmail, invitationId: id }),
      'INVITATION_NOT_FOUND'
    )
    if (decline.status === 'consume') return decline.result

    const caller = await db.query.user.findFirst({
      where: eq(user.id, userId),
      columns: { emailVerified: true }
    })
    if (!canClaimInvitations(caller)) return fail('EMAIL_NOT_VERIFIED')

    await db.delete(invitations).where(eq(invitations.id, id))
    return ok
  }

  return fail('Invalid operation on invitations')
}
