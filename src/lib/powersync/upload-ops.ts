import {
  UpdateType,
  type CommonPowerSyncDatabase,
  type CrudEntry
} from '@powersync/react-native'
import { getTableName } from 'drizzle-orm'

import { generatorSessions } from '@/data/client/db-schema'
import { CASCADE_EDGES } from '@/data/client/mutations/cascade-edges.generated'

/**
 * Drops deletes whose parent row is deleted in the same transaction. SQLite
 * needs them because the local views have no foreign keys, but Postgres
 * cascades the parent delete itself. Uploading them would cost one request
 * per run, and the server would reject the delete of a run still in progress.
 *
 * Deletes without `previousValues` were queued before the schema tracked
 * them. Their parent is unknown, so they are uploaded one by one.
 */
export function withoutCascadedDeletes(crud: CrudEntry[]): CrudEntry[] {
  const deletedRows = new Set(
    crud
      .filter(op => op.op === UpdateType.DELETE)
      .map(op => rowKey(op.table, op.id))
  )

  return crud.filter(
    op =>
      op.op !== UpdateType.DELETE ||
      !CASCADE_EDGES.some(
        edge =>
          getTableName(edge.child) === op.table &&
          deletedRows.has(
            rowKey(
              getTableName(edge.parent),
              op.previousValues?.[edge.childFk.name]
            )
          )
      )
  )
}

const rowKey = (table: string, id: unknown) => `${table}:${id}`

/**
 * The data to upload for `op`. A new run also carries the stop and time edits
 * still queued behind it, so a run that was started and stopped offline
 * arrives finished and does not clash with a run a colleague has open.
 *
 * An edit of the times carries the later edits too. The insert already stored
 * them, and a lone start time could contradict the stored stop time. A stop
 * goes up as it is, because the server treats it differently from an edit.
 */
export async function withQueuedSessionEdits(
  database: CommonPowerSyncDatabase,
  op: CrudEntry
): Promise<Record<string, unknown> | undefined> {
  const table = getTableName(generatorSessions)
  const isInsert = op.op === UpdateType.PUT
  const isTimeEdit =
    op.op === UpdateType.PATCH && op.opData?.stopped_by_user_id === undefined
  if (op.table !== table || (!isInsert && !isTimeEdit)) return op.opData

  const edits = await database.getAll<{ data: string }>(
    `SELECT json_extract(data, '$.data') AS data
     FROM ps_crud
     WHERE id > ?
       AND json_extract(data, '$.op') = 'PATCH'
       AND json_extract(data, '$.type') = ?
       AND json_extract(data, '$.id') = ?
     ORDER BY id`,
    [op.clientId, table, op.id]
  )

  return edits.reduce(
    (data, edit) => ({ ...data, ...JSON.parse(edit.data) }),
    op.opData
  )
}
