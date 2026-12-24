import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { PGlite } from '@electric-sql/pglite'

import {
  closeServerDatabase,
  createTestServerDatabase
} from '../../api/routers/powersync/__tests__/test-server-db'

const MIGRATIONS_DIR = join(__dirname, '../../migrations')

async function createMigratedDatabase() {
  const client = new PGlite()
  const files = readdirSync(MIGRATIONS_DIR)
    .filter(name => name.endsWith('.sql'))
    .sort()
  for (const name of files)
    await client.exec(readFileSync(join(MIGRATIONS_DIR, name), 'utf8'))
  return client
}

// NOT VALID only skips the rows that predate a rule; new writes are checked.
async function listConstraintsAndIndexes(client: PGlite) {
  const { rows } = await client.query(`
    SELECT conrelid::regclass::text AS "table", conname AS name,
      replace(pg_get_constraintdef(oid), ' NOT VALID', '') AS definition
    FROM pg_constraint
    WHERE connamespace = 'public'::regnamespace AND contype <> 'n'
    UNION ALL
    SELECT tablename, indexname, indexdef FROM pg_indexes
    WHERE schemaname = 'public'
    ORDER BY 1, 2, 3
  `)
  return rows
}

// The other tests build their tables from the Drizzle schema, so they do not
// notice a migration that leaves a rule out of the real database.
// Builds two databases, which can pass Jest's 5 seconds on a busy machine.
it('the migrations create the same constraints and indexes as the schema', async () => {
  const migrated = await createMigratedDatabase()
  const { client } = await createTestServerDatabase()
  try {
    const expected = await listConstraintsAndIndexes(client)
    expect(expected).not.toHaveLength(0)
    expect(await listConstraintsAndIndexes(migrated)).toEqual(expected)
  } finally {
    await migrated.close()
    await closeServerDatabase()
  }
}, 30_000)
