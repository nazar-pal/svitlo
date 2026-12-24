import { integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core'

// Fixed-window counters. Kept in Postgres because API routes run on isolates
// that share no memory.
export const rateLimits = pgTable('rate_limits', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  windowStartedAt: timestamp('window_started_at', {
    withTimezone: true
  }).notNull()
})
