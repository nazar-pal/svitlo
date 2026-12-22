import { eq } from 'drizzle-orm'

import { maintenanceTemplates } from '@/data/server/db-schema'

import { powersyncRouter } from '../index'
import { setupServerHandlersFixture } from './handlers/fixture'
import { IDS } from './seed-server'

// The real handlers against a real Postgres, so errors arrive the way drizzle
// throws them. See apply-write-integration-test.ts for why these are mocked.
jest.mock('@/env', () => ({
  env: {
    POWERSYNC_PRIVATE_KEY: 'test-powersync-private-key-at-least-32-chars',
    POWERSYNC_URL: 'https://powersync.example.test'
  }
}))
jest.mock('jose', () => ({ SignJWT: class {} }))
jest.mock('@orpc/server', () => ({ ORPCError: class extends Error {} }))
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

const applyWrite = (input: Write) =>
  applyWriteHandler({
    context: {
      db: fixture.testDb.db,
      session: { user: { id: IDS.admin, email: 'admin@test.com' } }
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
})
