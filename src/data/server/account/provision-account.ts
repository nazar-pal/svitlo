import { eq } from 'drizzle-orm'
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'

import * as schema from '@/data/server/db-schema'

const NEW_ACCOUNT_MS = 24 * 60 * 60 * 1000

/**
 * Gives a new user a first organization. Safe to run on every sign-in: once the
 * account is a day old, a user without organizations is assumed to have deleted
 * or left them on purpose.
 */
export async function provisionAccount<THKT extends PgQueryResultHKT>(
  db: PgDatabase<THKT, typeof schema>,
  userId: string,
  now = new Date()
) {
  const user = await db.query.user.findFirst({
    where: eq(schema.user.id, userId),
    columns: { createdAt: true }
  })
  if (!user) return

  const isNewAccount = now.getTime() - user.createdAt.getTime() < NEW_ACCOUNT_MS
  if (isNewAccount && !(await belongsToAnyOrganization(db, userId)))
    await db.insert(schema.organizations).values({
      id: crypto.randomUUID(),
      name: 'Default',
      adminUserId: userId,
      createdAt: now
    })
}

async function belongsToAnyOrganization<THKT extends PgQueryResultHKT>(
  db: PgDatabase<THKT, typeof schema>,
  userId: string
) {
  const owned = await db.query.organizations.findFirst({
    where: eq(schema.organizations.adminUserId, userId),
    columns: { id: true }
  })
  if (owned) return true

  const joined = await db.query.organizationMembers.findFirst({
    where: eq(schema.organizationMembers.userId, userId),
    columns: { id: true }
  })
  return joined !== undefined
}
