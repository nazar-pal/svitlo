import { appSchema } from '../app-schema'
import { tables } from '../tables'

describe('PowerSync app schema', () => {
  it('ignores empty updates and tracks previous values on every table', () => {
    expect(appSchema.tables).toHaveLength(Object.keys(tables).length)
    for (const table of appSchema.tables)
      expect(table).toMatchObject({
        ignoreEmptyUpdates: true,
        trackPrevious: true
      })
  })

  it('indexes the tables that are read per generator', () => {
    const indexedColumns = Object.fromEntries(
      appSchema.tables
        .filter(table => table.indexes.length > 0)
        .map(table => [
          table.name,
          table.indexes.map(index => index.columns.map(c => c.name))
        ])
    )
    expect(indexedColumns).toEqual({
      generator_sessions: [['generator_id', 'stopped_at']],
      generator_user_assignments: [['generator_id', 'user_id']],
      maintenance_records: [['generator_id']],
      maintenance_templates: [['generator_id']]
    })
  })
})
