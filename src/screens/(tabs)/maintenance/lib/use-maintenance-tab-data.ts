import {
  getAllGeneratorSessions,
  getAllMaintenanceRecords,
  getAllMaintenanceTemplates
} from '@/data/client/queries'
import { useGeneratorScope } from '@/lib/generator/use-generator-scope'
import { useDrizzleQuery } from '@/lib/hooks/use-drizzle-query'
import {
  computeAllMaintenanceItems,
  type MaintenanceItemInfo
} from '@/lib/maintenance/due'
import { differential } from '@/lib/powersync'
import { groupBy } from '@/lib/utils/group-by'
import { useNow } from '@/lib/utils/use-now'

import type { Generator } from '@/data/client/db-schema'

export function useMaintenanceTabData() {
  const {
    userOrgs,
    isOrgsLoading,
    admin,
    availableGenerators,
    effectiveScope,
    visibleGeneratorIds,
    setGeneratorScope
  } = useGeneratorScope()

  const { now } = useNow()

  const { data: allTemplates } = useDrizzleQuery(
    getAllMaintenanceTemplates(),
    differential()
  )
  const { data: allRecords } = useDrizzleQuery(
    getAllMaintenanceRecords(),
    differential()
  )
  const { data: allSessions } = useDrizzleQuery(
    getAllGeneratorSessions(),
    differential()
  )

  const visibleGenerators = availableGenerators.filter(g =>
    visibleGeneratorIds.has(g.id)
  )

  const templatesByGenerator = groupBy(allTemplates, t => t.generatorId)
  const recordsByGenerator = groupBy(allRecords, r => r.generatorId)
  const sessionsByGenerator = groupBy(allSessions, s => s.generatorId)

  const generatorsById = new Map<string, Generator>(
    visibleGenerators.map(g => [g.id, g])
  )

  const allItems: MaintenanceItemInfo[] = visibleGenerators.flatMap(gen =>
    computeAllMaintenanceItems(
      templatesByGenerator.get(gen.id) ?? [],
      recordsByGenerator.get(gen.id) ?? [],
      sessionsByGenerator.get(gen.id) ?? [],
      now
    )
  )

  const overdue = allItems.filter(i => i.urgency === 'overdue')
  const dueSoon = allItems.filter(i => i.urgency === 'due_soon')
  const upcoming = allItems.filter(
    i =>
      i.urgency === 'ok' &&
      (i.hoursRemaining !== null || i.daysRemaining !== null)
  )

  return {
    userOrgs,
    isOrgsLoading,
    admin,
    availableGenerators,
    effectiveScope,
    setGeneratorScope,
    overdue,
    dueSoon,
    upcoming,
    isEmpty: overdue.length + dueSoon.length + upcoming.length === 0,
    generatorsById
  }
}
