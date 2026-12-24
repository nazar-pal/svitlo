import { and, DrizzleQueryError, eq, inArray, ne, sql } from 'drizzle-orm'
import type { BatchItem } from 'drizzle-orm/batch'

import {
  generatorUserAssignments,
  generators,
  invitations,
  organizationMembers,
  user
} from '@/data/server/db-schema'
import { canClaimInvitations } from '@/data/server/invitations/can-claim'
import { serverLookup } from '@/data/server/registry'
import * as authz from '@/data/shared/authz/decisions'
import { runDecisionAsync } from '@/data/shared/facts/async-adapter'
import type { MemberRef } from '@/data/shared/members'

import { replayShieldNotFound } from './replay'
import { transformSyncRow } from '../transform'
import { fail, ok, type Db, type Insert, type TableHandler } from './types'

interface BatchQuery extends BatchItem<'pg'> {
  toSQL(): unknown
}

// Drizzle wraps the errors of a single query but not those of `db.batch`, where
// a connection cut mid-response throws a bare TypeError. applyWrite would take
// that for a bug and drop the write instead of keeping it queued.
async function runBatch(
  db: Db,
  queries: readonly [BatchQuery, ...BatchQuery[]]
) {
  // `db.batch` also builds the SQL. Building it here first lets an error in a
  // query itself, which no retry can fix, still count as a bug.
  for (const query of queries) query.toSQL()

  try {
    await db.batch(queries)
  } catch (error) {
    throw new DrizzleQueryError(
      'batch',
      [],
      error instanceof Error ? error : undefined
    )
  }
}

// One transaction, so an interrupted request cannot leave generators without
// an assignee or a member with half of their assignments.
async function transferAssignmentsAndRemoveMember(
  db: Db,
  {
    member,
    adminUserId,
    now
  }: { member: MemberRef; adminUserId: string; now: Date }
) {
  const memberAssignments = and(
    eq(generatorUserAssignments.userId, member.userId),
    inArray(
      generatorUserAssignments.generatorId,
      db
        .select({ id: generators.id })
        .from(generators)
        .where(eq(generators.organizationId, member.organizationId))
    )
  )

  await runBatch(db, [
    db
      .insert(generatorUserAssignments)
      .select(
        db
          .select({
            id: sql<string>`gen_random_uuid()`.as('id'),
            generatorId: generatorUserAssignments.generatorId,
            userId: sql<string>`${adminUserId}::text`.as('user_id'),
            assignedAt: sql<Date>`${now.toISOString()}::timestamptz`.as(
              'assigned_at'
            )
          })
          .from(generatorUserAssignments)
          .where(memberAssignments)
      )
      .onConflictDoNothing(),
    db.delete(generatorUserAssignments).where(
      and(
        memberAssignments,
        // Older versions let an admin join their own organization.
        ne(generatorUserAssignments.userId, adminUserId)
      )
    ),
    db.delete(organizationMembers).where(eq(organizationMembers.id, member.id))
  ])
}

export const handleOrganizationMembers: TableHandler = async ctx => {
  const { db, userId, userEmail, op, id, data } = ctx

  if (op === 'insert') {
    const values = transformSyncRow(organizationMembers, data)
    const orgId = values.organizationId as string
    // Joining takes the invitee's own consent: nobody adds someone else.
    if (values.userId !== userId) return fail('Not authorized to add members')

    const ownInvitations = and(
      eq(invitations.organizationId, orgId),
      eq(sql`LOWER(${invitations.inviteeEmail})`, userEmail.toLowerCase())
    )
    const deleteOwnInvitations = db.delete(invitations).where(ownInvitations)

    const lookup = serverLookup(db)
    const checkIsMember = () =>
      lookup('orgMembership.hasForUserAndOrg', {
        userId,
        organizationId: orgId
      })
    const isMember = await checkIsMember()
    const adminCheck = await runDecisionAsync(
      authz.isOrgAdmin,
      { userId, orgId },
      lookup
    )
    // Already in: a lost-ack replay, or an admin accepting an invitation to
    // their own organization.
    if (isMember || adminCheck.ok) {
      await deleteOwnInvitations
      return ok
    }

    const caller = await db.query.user.findFirst({
      where: eq(user.id, userId),
      columns: { emailVerified: true }
    })
    if (!canClaimInvitations(caller)) return fail('EMAIL_NOT_VERIFIED')

    const invitation = await db.query.invitations.findFirst({
      where: ownInvitations,
      columns: { id: true }
    })
    // Another upload of this accept may have used the invitation since the
    // membership was checked.
    if (!invitation)
      return (await checkIsMember()) ? ok : fail('INVITATION_NOT_FOUND')

    await runBatch(db, [
      db
        .insert(organizationMembers)
        .values({ ...values, id } as Insert<typeof organizationMembers>)
        .onConflictDoNothing(),
      deleteOwnInvitations
    ])
    return ok
  }

  if (op === 'delete') {
    const checks = ctx.checks.members

    // Try the admin-removes-member path first. If the caller is the org
    // admin, this resolves straight away with the member + adminUserId the
    // side effect needs.
    const remove = replayShieldNotFound(
      await checks.removeMember({ callerUserId: userId, memberId: id }),
      'MEMBER_NOT_FOUND'
    )
    if (remove.status === 'ok') {
      await transferAssignmentsAndRemoveMember(db, {
        member: remove.data.member,
        adminUserId: remove.data.adminUserId,
        now: ctx.now()
      })
      return ok
    }
    // Replay path: row already gone, sync queue should advance silently.
    if (remove.result.ok) return remove.result

    // Not authorized as admin. Fall back to the self-leave path. We need
    // the organization id for `leaveOrganization`; fetch the member row
    // directly here because `removeMember` doesn't expose it on failure.
    const member = await db.query.organizationMembers.findFirst({
      where: eq(organizationMembers.id, id),
      columns: { organizationId: true, userId: true }
    })
    if (!member) return ok
    if (member.userId !== userId) return remove.result

    // The membership existed a moment ago, so another upload of this write may
    // have removed it since.
    const leave = replayShieldNotFound(
      await checks.leaveOrganization({
        userId,
        organizationId: member.organizationId
      }),
      'NOT_MEMBER_OF_ORG'
    )
    if (leave.status === 'consume') return leave.result
    await transferAssignmentsAndRemoveMember(db, {
      member: leave.data.member,
      adminUserId: leave.data.adminUserId,
      now: ctx.now()
    })
    return ok
  }

  return fail('Invalid operation on organization_members')
}
