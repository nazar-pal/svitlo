import { DrizzleAppSchema } from '@powersync/drizzle-driver'

import { tables } from './tables'

// `DrizzleAppSchema` only reads `casing` from its own options argument, so
// these have to be set table by table.
const tableOptions = {
  // A save that changes nothing must not queue an empty PATCH.
  ignoreEmptyUpdates: true,
  // Deletes otherwise carry only a row id. The connector needs the parent ids
  // to skip cascaded deletes, and the names to describe a rejected change.
  trackPrevious: true
}

export const appSchema = new DrizzleAppSchema(
  Object.fromEntries(
    Object.entries(tables).map(([key, tableDefinition]) => [
      key,
      { tableDefinition, options: tableOptions }
    ])
  )
)
