import { eq } from 'drizzle-orm'

import {
  maintenanceTemplates,
  organizationMembers
} from '@/data/server/db-schema'

import { powersyncRouter } from '../index'
import { setupServerHandlersFixture } from './handlers/fixture'
import { IDS, seedInvitation } from './seed-server'

// The real handlers against a real Postgres, so errors arrive the way drizzle
// throws them. See apply-write-integration-test.ts for why these are mocked.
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

interface Write {
  table: string
  op: 'insert' | 'update' | 'delete'
  id: string
  data?: Record<string, unknown>
}

const applyWriteHandler = powersyncRouter.applyWrite as unknown as (args: {
  context: unknown
  input: Write
}) => Promise<unknown>

const fixture = setupServerHandlersFixture()

interface Caller {
  id: string
  email: string
}

const ADMIN: Caller = { id: IDS.admin, email: 'admin@test.com' }
const OUTSIDER: Caller = { id: IDS.outsider, email: 'outsider@test.com' }

const applyWrite = (input: Write, user = ADMIN) =>
  applyWriteHandler({
    context: {
      db: fixture.testDb.db,
      session: { user }
    },
    input
  })

describe('applyWrite against Postgres', () => {
  it('reports a CHECK violation as a structured rejection', async () => {
    const id = crypto.randomUUID()
    const result = await applyWrite({
      table: 'maintenance_templates',
      op: 'insert',
      id,
      data: {
        generator_id: IDS.generator,
        task_name: 'Oil change',
        trigger_type: 'hours'
      }
    })

    expect(result).toMatchObject({
      ok: false,
      rejection: { code: '23514', constraint: 'trigger_fields_match_type' }
    })
    expect(JSON.stringify(result)).not.toContain('Failed query')
    const row = await fixture.testDb.db.query.maintenanceTemplates.findFirst({
      where: eq(maintenanceTemplates.id, id)
    })
    expect(row).toBeUndefined()
  })

  it('reports an unparseable date as a permanent failure', async () => {
    expect(
      await applyWrite({
        table: 'organizations',
        op: 'insert',
        id: crypto.randomUUID(),
        data: { name: 'Home', created_at: 'garbage' }
      })
    ).toEqual({ ok: false, error: 'Invalid created_at' })
  })

  it('reports a malformed id as a permanent failure', async () => {
    expect(
      await applyWrite({
        table: 'generator_sessions',
        op: 'delete',
        id: 'not-a-uuid'
      })
    ).toMatchObject({ ok: false, rejection: { code: '22P02' } })
  })

  describe('writes that run as a batch', () => {
    const accept: Write = {
      table: 'organization_members',
      op: 'insert',
      id: '00000000-0000-0000-0000-000000000009',
      data: {
        organization_id: IDS.org,
        user_id: IDS.outsider,
        joined_at: '2026-01-15T12:00:00Z'
      }
    }
    const remove: Write = {
      table: 'organization_members',
      op: 'delete',
      id: IDS.membership
    }

    beforeEach(async () => {
      await seedInvitation(fixture.testDb.db, OUTSIDER.email)
      jest.spyOn(console, 'error').mockImplementation(() => {})
    })

    afterEach(() => {
      jest.restoreAllMocks()
    })

    // The neon driver throws a bare TypeError when the connection is cut
    // mid-response, whether or not the transaction was committed.
    it.each([
      { name: 'accept', write: accept, user: OUTSIDER, committed: false },
      { name: 'accept', write: accept, user: OUTSIDER, committed: true },
      { name: 'remove', write: remove, user: ADMIN, committed: false },
      { name: 'remove', write: remove, user: ADMIN, committed: true }
    ])(
      'keeps $name queued when the response is cut (committed: $committed)',
      async ({ write, user, committed }) => {
        const { db } = fixture.testDb
        const runForReal = db.batch
        jest.spyOn(db, 'batch').mockImplementationOnce(async queries => {
          if (committed) await runForReal(queries)
          throw new TypeError('terminated')
        })

        await expect(applyWrite(write, user)).rejects.toMatchObject({
          code: 'SERVICE_UNAVAILABLE'
        })
        expect(await applyWrite(write, user)).toEqual({ ok: true })
      }
    )

    it('rejects a query that cannot be built for good', async () => {
      jest
        .spyOn(organizationMembers.joinedAt, 'mapToDriverValue')
        .mockImplementation(() => {
          throw new TypeError('unexpected bug')
        })

      expect(await applyWrite(accept, OUTSIDER)).toEqual({
        ok: false,
        error: 'Unexpected server error'
      })
    })
  })
})
