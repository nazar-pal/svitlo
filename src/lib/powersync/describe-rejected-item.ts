import type {
  CommonPowerSyncDatabase,
  CrudEntry
} from '@powersync/react-native'
import { parseISO } from 'date-fns'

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
  // A refused row is the user's own: they tried to join or leave.
  organization_members: {
    idColumn: 'organization_id',
    sql: 'SELECT name FROM organizations WHERE id = ?'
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

/**
 * When a rejected run or maintenance record took place, so that the user can
 * find it or enter it again. `data` is the uploaded data, which for a new run
 * includes its queued stop. A refused stop keeps the time that was not saved.
 */
export function rejectedItemTimes(
  op: CrudEntry,
  data: Record<string, unknown> | undefined
) {
  const values = { ...data, ...op.previousValues }
  return {
    occurredAt: toTimestamp(values.started_at ?? values.performed_at),
    endedAt: toTimestamp(values.stopped_at ?? data?.stopped_at)
  }
}

const toTimestamp = (value: unknown) =>
  typeof value === 'string' ? parseISO(value).getTime() || undefined : undefined
