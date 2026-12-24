import { PGlite } from '@electric-sql/pglite'
import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api'
import { getTableName, is, sql } from 'drizzle-orm'
import { PgTable } from 'drizzle-orm/pg-core'
import { drizzle } from 'drizzle-orm/pglite'

import * as schema from '@/data/server/db-schema'
import { CUSTOM_TRIGGERS } from '@/data/server/db-schema/triggers'

let client: PGlite
let drizzleDb: ReturnType<typeof drizzle<typeof schema>>

// Auto-derived from schema exports. No manual sync needed.
const SERVER_TABLES = Object.values(schema).filter(v => is(v, PgTable))

export async function createTestServerDatabase() {
  client = new PGlite()
  drizzleDb = drizzle(client, { schema })

  await createTables()
  await applyTriggers()

  return { db: Object.assign(drizzleDb, { batch, transaction }), client }
}

// neon-http's `db.batch` (one transaction) does not exist on the PGlite
// driver. PGlite has a single connection, so BEGIN covers the queries below.
async function batch(queries: readonly PromiseLike<unknown>[]) {
  const results: unknown[] = []
  await client.exec('BEGIN')
  try {
    for (const query of queries) results.push(await query)
    await client.exec('COMMIT')
  } catch (error) {
    await client.exec('ROLLBACK')
    throw error
  }
  return results
}

// neon-http has no interactive transactions, so code under test must not use
// them.
function transaction(): never {
  throw new Error('No transactions support in neon-http driver')
}

export async function resetServerDatabase() {
  const tableNames = SERVER_TABLES.map(t => `"${getTableName(t)}"`).join(', ')
  await drizzleDb.execute(sql.raw(`TRUNCATE TABLE ${tableNames} CASCADE`))
}

export async function closeServerDatabase() {
  await client.close()
}

// ── Triggers (cannot be expressed in Drizzle schema) ───────────────────────

async function applyTriggers() {
  await client.exec(CUSTOM_TRIGGERS)
}

// ── DDL from Drizzle schema ─────────────────────────────────────────────────

async function createTables() {
  const emptySnapshot = {
    version: '7' as const,
    dialect: 'postgresql' as const,
    id: '00000000-0000-0000-0000-000000000000',
    prevId: '',
    tables: {},
    views: {},
    enums: {},
    schemas: {},
    sequences: {},
    roles: {},
    policies: {},
    _meta: { tables: {}, columns: {}, schemas: {} }
  }

  const currentSnapshot = generateDrizzleJson(schema)
  const statements = await generateMigration(emptySnapshot, currentSnapshot)

  for (const stmt of statements) await client.exec(stmt)
}
