import { lt, sql } from 'drizzle-orm'
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'

import type * as schema from './db-schema'
import { rateLimits } from './db-schema/rate-limits'

// Longer than every window in use.
const KEEP_MS = 2 * 24 * 60 * 60 * 1000

interface RateLimit {
  key: string
  limit: number
  windowMs: number
  now?: Date
}

/**
 * Counts one request against `key` and reports whether it is still allowed.
 * A single upsert, so concurrent requests cannot both take the last slot.
 */
export async function consumeRateLimit<THKT extends PgQueryResultHKT>(
  db: PgDatabase<THKT, typeof schema>,
  { key, limit, windowMs, now = new Date() }: RateLimit
): Promise<boolean> {
  const expired = sql`${rateLimits.windowStartedAt} <= ${new Date(now.getTime() - windowMs).toISOString()}::timestamptz`

  const [row] = await db
    .insert(rateLimits)
    .values({ key, count: 1, windowStartedAt: now })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`CASE WHEN ${expired} THEN 1 ELSE ${rateLimits.count} + 1 END`,
        windowStartedAt: sql`CASE WHEN ${expired} THEN excluded.window_started_at ELSE ${rateLimits.windowStartedAt} END`
      }
    })
    .returning({ count: rateLimits.count })

  // Clean up when a window opens, so that the table holds recent callers only.
  if (row?.count === 1)
    await db
      .delete(rateLimits)
      .where(lt(rateLimits.windowStartedAt, new Date(now.getTime() - KEEP_MS)))

  return row !== undefined && row.count <= limit
}
