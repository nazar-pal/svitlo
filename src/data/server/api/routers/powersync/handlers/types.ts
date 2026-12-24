import type { db } from '@/data/server'
import type { CheckFacade } from '@/data/shared/checks'

// `error` is a mutation code from `@/data/shared/errors.ts` whenever one fits:
// the client translates those for the user. Any other text is for developers,
// and the user only sees that the change was not accepted.
export type MutationResult = { ok: true } | { ok: false; error: string }

export const ok: MutationResult = { ok: true }
export const fail = (error: string): MutationResult => ({ ok: false, error })

export type Db = typeof db

export type Insert<T extends { $inferInsert: unknown }> = T['$inferInsert']

export const isParseableDateString = (value: unknown): value is string =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value))

// Phones a few minutes ahead of the server must not lose an edit or a record
// that ends "now", so future-time rules compare against this instead.
const CLOCK_SKEW_TOLERANCE_MS = 5 * 60 * 1000

export const withClockSkew = (now: Date): Date =>
  new Date(now.getTime() + CLOCK_SKEW_TOLERANCE_MS)

export const earlierOf = (a: Date, b: Date): Date => (a < b ? a : b)

export interface WriteContext {
  db: Db
  userId: string
  userEmail: string
  op: 'insert' | 'update' | 'delete'
  id: string
  data: Record<string, unknown>
  now: () => Date
  checks: CheckFacade
}

export type TableHandler = (ctx: WriteContext) => Promise<MutationResult>
