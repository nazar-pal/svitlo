import type { GeneratorSession } from '@/data/client/db-schema/generators'
import type { MaintenanceRecord } from '@/data/client/db-schema/maintenance'
import type { Filter } from '@/lib/activity-filters'
import type { TFunction } from 'i18next'

export type ActivityListItem =
  | {
      type: 'session'
      id: string
      timestamp: string
      canEdit: boolean
      session: GeneratorSession
    }
  | {
      type: 'maintenance'
      id: string
      timestamp: string
      canEdit: boolean
      record: MaintenanceRecord
      templateName: string
    }

export function buildActivityItems(
  sessions: GeneratorSession[],
  records: MaintenanceRecord[],
  templates: { id: string; taskName: string }[],
  filter: Filter,
  /**
   * Whether the viewer may edit or delete an entry recorded by this user: the
   * `isOwnerOrGeneratorAdmin` rule. Passed in rather than read with `usePolicy`,
   * which would run live queries for every row.
   */
  canModify: (ownerUserId: string) => boolean,
  t: TFunction
): ActivityListItem[] {
  const templateMap = new Map(templates.map(tmpl => [tmpl.id, tmpl.taskName]))

  const items: ActivityListItem[] = []

  if (filter !== 'maintenance')
    for (const session of sessions)
      items.push({
        type: 'session',
        id: session.id,
        timestamp: session.startedAt,
        canEdit:
          session.stoppedAt !== null && canModify(session.startedByUserId),
        session
      })

  if (filter !== 'sessions')
    for (const record of records)
      items.push({
        type: 'maintenance',
        id: record.id,
        timestamp: record.performedAt,
        canEdit: canModify(record.performedByUserId),
        record,
        templateName:
          templateMap.get(record.templateId) ?? t('activity.unknownTask')
      })

  items.sort((a, b) => b.timestamp.localeCompare(a.timestamp))
  return items
}
