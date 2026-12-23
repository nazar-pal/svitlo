import { NeonDbError } from '@neondatabase/serverless'
import { ORPCError } from '@orpc/server'
import { DrizzleQueryError } from 'drizzle-orm'

import { tableHandlers } from '../handlers'
import { powersyncRouter } from '../index'
import { InvalidWireValueError } from '../transform'

// `applyWrite`'s only non-trivial behaviour is the catch block that decides
// whether the client drops the write (a returned `ok: false`) or keeps it
// queued (a throw). That logic lives inside the oRPC handler. `orpc.ts` loads
// the database and auth, so its procedure builder is shimmed:
// `protectedProcedure.input().handler(fn)` returns `fn`, exposing the real
// handler from `index.ts` for direct invocation. `@/env` and `jose` (only used
// by the unrelated `token` procedure) are stubbed so the module loads.
jest.mock('@/env', () => ({
  env: {
    POWERSYNC_PRIVATE_KEY: 'test-powersync-private-key-at-least-32-chars',
    POWERSYNC_URL: 'https://powersync.example.test'
  }
}))
jest.mock('jose', () => ({ SignJWT: class {} }))
jest.mock('../../../orpc', () => {
  const procedure = {
    input: () => procedure,
    handler: (fn: unknown) => fn
  }
  return { protectedProcedure: procedure }
})

// The categorization seam cares only about the *shape* of the thrown error,
// not which table produced it. A controllable handler registry lets each test
// drive the catch block with a precise error.
jest.mock('../handlers', () => ({ tableHandlers: {} }))

interface ApplyWriteRejection {
  code: string
  message: string
  constraint?: string
  table: string
}

type ApplyWriteResult =
  | { ok: true }
  | { ok: false; error: string }
  | { ok: false; rejection: ApplyWriteRejection }

interface ApplyWriteArgs {
  context: { db: unknown; session: { user: { id: string; email: string } } }
  input: {
    table: string
    op: 'insert' | 'update' | 'delete'
    id: string
    data?: Record<string, unknown>
  }
}

// The shimmed builder returns the raw handler; cast to its call signature.
const applyWriteHandler = powersyncRouter.applyWrite as unknown as (
  args: ApplyWriteArgs
) => Promise<ApplyWriteResult>

function applyWrite(
  table: string,
  op: ApplyWriteArgs['input']['op'] = 'insert'
): Promise<ApplyWriteResult> {
  return applyWriteHandler({
    context: {
      db: {},
      session: { user: { id: 'user-1', email: 'admin@test.com' } }
    },
    input: { table, op, id: 'row-1', data: {} }
  })
}

function neonError(
  message: string,
  code: string | undefined,
  constraint?: string
): NeonDbError {
  const error = new NeonDbError(message)
  error.code = code
  error.constraint = constraint
  return error
}

describe('powersyncRouter.applyWrite — rejection categorization', () => {
  beforeEach(() => {
    for (const key of Object.keys(tableHandlers))
      delete (tableHandlers as Partial<Record<string, unknown>>)[key]
    jest.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  // ── constraint violations → structured rejection (the deepest leverage) ────

  it('routes a 23xxx integrity-constraint violation to a rejection', async () => {
    tableHandlers.maintenance_templates = async () => {
      throw neonError(
        'new row violates check constraint',
        '23514',
        'trigger_fields_match_type'
      )
    }

    const result = await applyWrite('maintenance_templates')

    expect(result).toEqual({
      ok: false,
      rejection: {
        code: '23514',
        message: 'new row violates check constraint',
        constraint: 'trigger_fields_match_type',
        table: 'maintenance_templates'
      }
    })
  })

  it('routes a 22xxx data-exception to a rejection', async () => {
    tableHandlers.organizations = async () => {
      throw neonError('value too long for type', '22001')
    }

    const result = await applyWrite('organizations')

    expect(result).toEqual({
      ok: false,
      rejection: {
        code: '22001',
        message: 'value too long for type',
        table: 'organizations'
      }
    })
  })

  it('routes a 54xxx program-limit error to a rejection', async () => {
    tableHandlers.invitations = async () => {
      throw neonError('index row size exceeds btree maximum', '54000')
    }

    const result = await applyWrite('invitations')

    expect(result).toEqual({
      ok: false,
      rejection: {
        code: '54000',
        message: 'index row size exceeds btree maximum',
        table: 'invitations'
      }
    })
  })

  it('routes a P0001 trigger raise_exception to a rejection', async () => {
    tableHandlers.organizations = async () => {
      throw neonError('admin_user_id cannot be changed', 'P0001')
    }

    const result = await applyWrite('organizations')

    expect(result).toEqual({
      ok: false,
      rejection: {
        code: 'P0001',
        message: 'admin_user_id cannot be changed',
        table: 'organizations'
      }
    })
  })

  it('reports a start that lost a race with the code the client translates', async () => {
    tableHandlers.generator_sessions = async () => {
      throw new DrizzleQueryError(
        'insert into "generator_sessions"',
        [],
        neonError(
          'duplicate key value violates unique constraint',
          '23505',
          'generator_sessions_one_active_per_generator'
        )
      )
    }

    expect(await applyWrite('generator_sessions')).toEqual({
      ok: false,
      error: 'GENERATOR_ALREADY_ACTIVE'
    })
  })

  // drizzle-orm wraps every driver error and puts the SQL and its parameters
  // into its own message, so production never sees a bare NeonDbError outside
  // `db.batch`.
  it('unwraps the driver error from a DrizzleQueryError', async () => {
    tableHandlers.organizations = async () => {
      throw new DrizzleQueryError(
        'insert into "organizations"',
        ['PRIVATE'],
        neonError(
          'new row violates check constraint',
          '23514',
          'chk_organizations_name_not_empty'
        )
      )
    }

    const result = await applyWrite('organizations')

    expect(result).toEqual({
      ok: false,
      rejection: {
        code: '23514',
        message: 'new row violates check constraint',
        constraint: 'chk_organizations_name_not_empty',
        table: 'organizations'
      }
    })
  })

  // ── anything that may pass on retry → throw, so the write stays queued ─────

  it.each([
    ['connection failure', neonError('connection failure', '08006')],
    ['fetch failure without a code', neonError('fetch failed', undefined)],
    ['too many connections', neonError('too many clients', '53300')],
    ['server shutdown', neonError('terminating connection', '57P01')],
    ['unknown SQLSTATE', neonError('relation does not exist', '42P01')]
  ])('throws a generic retryable error on %s', async (_name, cause) => {
    for (const thrown of [
      cause,
      new DrizzleQueryError('insert into "organizations"', ['PRIVATE'], cause)
    ]) {
      tableHandlers.organizations = async () => {
        throw thrown
      }

      const error = await applyWrite('organizations').then(
        () => null,
        (reason: unknown) => reason
      )

      expect(error).toBeInstanceOf(ORPCError)
      // App 1.0.7 drops a write when the error message contains "403" or
      // "forbidden", so the driver's own text must not reach it.
      expect(error).toMatchObject({
        code: 'SERVICE_UNAVAILABLE',
        message: 'Could not save the change, try again later'
      })
    }
    // The log must not hold user data.
    expect(JSON.stringify(jest.mocked(console.error).mock.calls)).not.toContain(
      'PRIVATE'
    )
  })

  // ── bugs → permanent, or one bad row would block the queue forever ─────────

  it('logs a non-database error and rejects the write for good', async () => {
    tableHandlers.organizations = async () => {
      throw new TypeError('unexpected bug')
    }

    const result = await applyWrite('organizations')

    expect(result).toEqual({ ok: false, error: 'Unexpected server error' })
    expect(console.error).toHaveBeenCalledTimes(1)
  })

  it('rejects an unparseable value for good', async () => {
    tableHandlers.organizations = async () => {
      throw new InvalidWireValueError('Invalid created_at')
    }

    const result = await applyWrite('organizations')

    expect(result).toEqual({ ok: false, error: 'Invalid created_at' })
  })

  it('accepts an empty update without calling the handler', async () => {
    const handler = jest.fn()
    tableHandlers.maintenance_templates = handler

    expect(await applyWrite('maintenance_templates', 'update')).toEqual({
      ok: true
    })
    expect(handler).not.toHaveBeenCalled()
  })

  // ── non-throwing paths pass through unchanged ──────────────────────────────

  it('passes through a handler success', async () => {
    tableHandlers.organizations = async () => ({ ok: true })

    const result = await applyWrite('organizations')

    expect(result).toEqual({ ok: true })
  })

  it('passes through a handler authorization failure unchanged', async () => {
    tableHandlers.organizations = async () => ({
      ok: false,
      error: 'Not authorized'
    })

    const result = await applyWrite('organizations')

    expect(result).toEqual({ ok: false, error: 'Not authorized' })
  })

  it('returns an error for an unhandled table without reaching the catch', async () => {
    const result = await applyWrite('not_a_real_table')

    expect(result).toEqual({
      ok: false,
      error: 'Unhandled table: not_a_real_table'
    })
  })
})
