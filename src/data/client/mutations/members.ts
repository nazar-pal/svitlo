import { and, eq, inArray } from 'drizzle-orm'

import {
  generators,
  generatorUserAssignments,
  organizationMembers
} from '@/data/client/db-schema'
import type { CheckFacade } from '@/data/shared/checks'

import type { MutationContext } from './context'
import { defineMutation } from './pipeline'

type RemoveMemberCheck = Awaited<
  ReturnType<CheckFacade['members']['removeMember']>
>
type LeaveOrganizationCheck = Awaited<
  ReturnType<CheckFacade['members']['leaveOrganization']>
>

export function createMemberMutations(ctx: MutationContext) {
  return {
    removeMember: defineMutation<
      [string, string],
      undefined,
      RemoveMemberCheck
    >(ctx, {
      check: (c, [callerUserId, memberId]) =>
        c.checks.members.removeMember({ callerUserId, memberId }),
      tx: true,
      // Each assignment moves to the admin before the membership is deleted.
      apply: async ({ ctx: c, db, checkOk: { member, adminUserId } }) => {
        const assignedAt = c.now().toISOString()
        const memberAssignments = await db
          .select({ generatorId: generatorUserAssignments.generatorId })
          .from(generatorUserAssignments)
          .innerJoin(
            generators,
            eq(generatorUserAssignments.generatorId, generators.id)
          )
          .where(
            and(
              eq(generatorUserAssignments.userId, member.userId),
              eq(generators.organizationId, member.organizationId)
            )
          )

        for (const { generatorId } of memberAssignments) {
          await db
            .delete(generatorUserAssignments)
            .where(
              and(
                eq(generatorUserAssignments.generatorId, generatorId),
                eq(generatorUserAssignments.userId, member.userId)
              )
            )

          const adminAssignment = await db
            .select({ id: generatorUserAssignments.id })
            .from(generatorUserAssignments)
            .where(
              and(
                eq(generatorUserAssignments.generatorId, generatorId),
                eq(generatorUserAssignments.userId, adminUserId)
              )
            )
            .limit(1)
            .get()

          if (!adminAssignment)
            await db.insert(generatorUserAssignments).values({
              id: c.newId(),
              generatorId,
              userId: adminUserId,
              assignedAt
            })
        }

        await db
          .delete(organizationMembers)
          .where(eq(organizationMembers.id, member.id))
      }
    }),

    leaveOrganization: defineMutation<
      [string, string],
      undefined,
      LeaveOrganizationCheck
    >(ctx, {
      check: (c, [userId, organizationId]) =>
        c.checks.members.leaveOrganization({ userId, organizationId }),
      tx: true,
      // A member may not touch assignments, so the server hands them to the
      // admin when it applies the membership delete. That delete has to be
      // uploaded first: afterwards the assignment deletes find no row and pass.
      apply: async ({ db, args: [userId, organizationId], checkOk }) => {
        await db
          .delete(organizationMembers)
          .where(eq(organizationMembers.id, checkOk.member.id))
        await db
          .delete(generatorUserAssignments)
          .where(
            and(
              eq(generatorUserAssignments.userId, userId),
              inArray(
                generatorUserAssignments.generatorId,
                db
                  .select({ id: generators.id })
                  .from(generators)
                  .where(eq(generators.organizationId, organizationId))
              )
            )
          )
      }
    })
  }
}
