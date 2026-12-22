import type {
  CommonPowerSyncDatabase,
  CrudEntry
} from '@powersync/react-native'

const OWN_NAME_COLUMN: Record<string, string> = {
  organizations: 'name',
  generators: 'title',
  maintenance_templates: 'task_name',
  invitations: 'invitee_email'
}

const RELATED_NAME: Record<string, { idColumn: string; sql: string }> = {
  generator_sessions: {
    idColumn: 'generator_id',
    sql: 'SELECT title AS name FROM generators WHERE id = ?'
  },
  maintenance_records: {
    idColumn: 'template_id',
    sql: 'SELECT task_name AS name FROM maintenance_templates WHERE id = ?'
  },
  generator_user_assignments: {
    idColumn: 'user_id',
    sql: 'SELECT name FROM user WHERE id = ?'
  },
  organization_members: {
    idColumn: 'user_id',
    sql: 'SELECT name FROM user WHERE id = ?'
  }
}

/**
 * A name the user recognises for a rejected change. It is resolved when the
 * rejection arrives, because the next checkpoint removes a rejected insert
 * from the local database.
 */
export async function describeRejectedItem(
  database: CommonPowerSyncDatabase,
  op: CrudEntry
): Promise<string | undefined> {
  // Previous values win: a rejected rename reverts to the old name.
  const values = { ...op.opData, ...op.previousValues }

  const ownColumn = OWN_NAME_COLUMN[op.table]
  if (ownColumn) return values[ownColumn]

  const related = RELATED_NAME[op.table]
  if (!related || !values[related.idColumn]) return undefined
  const row = await database.getOptional<{ name: string }>(related.sql, [
    values[related.idColumn]
  ])
  return row?.name
}
