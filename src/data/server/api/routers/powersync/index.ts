import { NeonDbError } from '@neondatabase/serverless'
import { ORPCError } from '@orpc/server'
import { DrizzleQueryError } from 'drizzle-orm'
import { SignJWT } from 'jose'
import { z } from 'zod'

import { env } from '@/env'

import { protectedProcedure } from '../../orpc'
import { tableHandlers, type WriteContext } from './handlers'
import { buildServerChecks } from './handlers/checks'
import { InvalidWireValueError } from './transform'

// PowerSync picks the verification key by this id: it must equal the `kid` in
// powersync/service.yaml and on the live instance. To change it, first add the
// new key to PowerSync next to the old one.
const KEY_ID = 'svitlo-dev-1'

const SECRET = new TextEncoder().encode(env.POWERSYNC_PRIVATE_KEY)

// Short-lived token — PowerSync SDK auto-refreshes via fetchCredentials
const TOKEN_LIFETIME_SECONDS = 5 * 60

interface SyncRejection {
  code: string
  message: string
  constraint?: string
  table: string
}

interface DatabaseFailure {
  sqlState?: string
  message: string
  constraint?: string
}

const SQL_STATE = /^[0-9A-Z]{5}$/

/**
 * Finds the driver error behind `error`, or null when the database was not
 * involved. Drizzle wraps driver errors in `.cause` and puts the SQL and its
 * parameters in its own message, so only the innermost error may be logged or
 * returned; `db.batch` throws the driver error bare.
 */
function findDatabaseFailure(error: unknown): DatabaseFailure | null {
  let isDatabaseError = false
  let current = error
  while (current instanceof Error) {
    if (current instanceof DrizzleQueryError || current instanceof NeonDbError)
      isDatabaseError = true

    if (
      'code' in current &&
      typeof current.code === 'string' &&
      SQL_STATE.test(current.code)
    )
      return {
        sqlState: current.code,
        message: current.message,
        constraint:
          'constraint' in current && typeof current.constraint === 'string'
            ? current.constraint
            : undefined
      }

    if (!(current.cause instanceof Error)) break
    current = current.cause
  }
  if (!isDatabaseError || !(current instanceof Error)) return null
  return {
    message:
      current instanceof DrizzleQueryError ? 'Query failed' : current.message
  }
}

/**
 * 22xxx = data exception, 23xxx = integrity constraint violation,
 * P0001 = raise_exception (triggers). Sending the same write again would fail
 * the same way; any other database failure may pass on retry.
 */
const isPermanentSqlState = (sqlState: string): boolean =>
  /^(22|23|P0001$)/.test(sqlState)

export const powersyncRouter = {
  token: protectedProcedure.handler(async ({ context }) => {
    const userId = context.session.user.id
    const now = Math.floor(Date.now() / 1000)
    const expiresAt = now + TOKEN_LIFETIME_SECONDS

    const token = await new SignJWT({ sub: userId, iat: now, exp: expiresAt })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT', kid: KEY_ID })
      .setAudience(env.POWERSYNC_URL)
      .sign(SECRET)

    return {
      token,
      endpoint: env.POWERSYNC_URL,
      expiresAt: new Date(expiresAt * 1000).toISOString()
    }
  }),

  applyWrite: protectedProcedure
    .input(
      z.object({
        table: z.string(),
        op: z.enum(['insert', 'update', 'delete']),
        id: z.string(),
        data: z.record(z.string(), z.unknown()).optional()
      })
    )
    .handler(async ({ context, input }) => {
      // The client drops a write that comes back `ok: false` and keeps it
      // queued when this throws, so only failures that a retry cannot fix may
      // be returned.
      const wctx: WriteContext = {
        db: context.db,
        userId: context.session.user.id,
        userEmail: context.session.user.email,
        op: input.op,
        id: input.id,
        data: input.data ?? {},
        now: () => new Date(),
        checks: buildServerChecks(context.db)
      }

      try {
        const handler = tableHandlers[input.table]
        if (!handler)
          return {
            ok: false as const,
            error: `Unhandled table: ${input.table}`
          }
        // PowerSync queues an empty PATCH when an update changed nothing.
        if (input.op === 'update' && Object.keys(wctx.data).length === 0)
          return { ok: true as const }

        // `await` is required: a bare `return handler(wctx)` lets the handler's
        // rejection escape this try/catch.
        return await handler(wctx)
      } catch (error) {
        if (error instanceof InvalidWireValueError)
          return { ok: false as const, error: error.message }

        const failure = findDatabaseFailure(error)
        // Two members started the generator at the same moment.
        if (
          failure?.constraint === 'generator_sessions_one_active_per_generator'
        )
          return { ok: false as const, error: 'GENERATOR_ALREADY_ACTIVE' }

        if (failure?.sqlState && isPermanentSqlState(failure.sqlState)) {
          const rejection: SyncRejection = {
            code: failure.sqlState,
            message: failure.message,
            constraint: failure.constraint,
            table: input.table
          }
          return { ok: false as const, rejection }
        }

        const label = `[applyWrite] ${input.table}.${input.op} failed`
        if (failure) {
          console.error(`${label}:`, failure.sqlState, failure.message)
          throw new ORPCError('SERVICE_UNAVAILABLE', {
            message: 'Could not save the change, try again later'
          })
        }

        // A bug, not an outage: retrying would block the client's queue forever.
        console.error(`${label}:`, error)
        return { ok: false as const, error: 'Unexpected server error' }
      }
    })
}
