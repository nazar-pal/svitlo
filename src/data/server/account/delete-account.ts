import { eq, or, sql } from 'drizzle-orm'

import type { db as serverDb } from '@/data/server'
import {
  account,
  generatorUserAssignments,
  invitations,
  organizationMembers,
  organizations,
  session,
  user
} from '@/data/server/db-schema'
import { canClaimInvitations } from '@/data/server/invitations/can-claim'

/**
 * Deletes everything that belongs to the user and anonymizes the user row. The
 * row itself stays because runs and maintenance records in other people's
 * organizations need an author.
 *
 * Uses `batch` because neon-http has no interactive transactions. Running it
 * again for an already deleted user changes nothing.
 *
 * The user's generator assignments are dropped on purpose, not handed to the
 * admin as they are when a member leaves: the admin has access anyway.
 */
export async function deleteAccount(db: typeof serverDb, userId: string) {
  const row = await db.query.user.findFirst({
    where: eq(user.id, userId),
    columns: { email: true, emailVerified: true }
  })
  if (!row) return

  // Someone who never proved they own the address must not be able to remove
  // invitations addressed to it.
  const ownsAddress = canClaimInvitations(row)

  await db.batch([
    db
      .delete(invitations)
      .where(
        or(
          eq(invitations.invitedByUserId, userId),
          eq(invitations.inviteeUserId, userId),
          ownsAddress
            ? eq(
                sql`LOWER(${invitations.inviteeEmail})`,
                row.email.toLowerCase()
              )
            : undefined
        )
      ),
    db
      .delete(generatorUserAssignments)
      .where(eq(generatorUserAssignments.userId, userId)),
    db
      .delete(organizationMembers)
      .where(eq(organizationMembers.userId, userId)),
    db.delete(organizations).where(eq(organizations.adminUserId, userId)),
    db.delete(session).where(eq(session.userId, userId)),
    db.delete(account).where(eq(account.userId, userId)),
    db
      .update(user)
      .set({
        name: 'Deleted user',
        email: `deleted-${userId}@deleted.invalid`,
        emailVerified: false,
        image: null
      })
      .where(eq(user.id, userId))
  ])
}
