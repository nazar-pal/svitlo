import {
  getAllGeneratorSessions,
  getAllMaintenanceRecords,
  getAllMaintenanceTemplates,
  getAllUsers
} from '@/data/client/queries'
import type { Filter } from '@/lib/activity-filters'
import { useGeneratorScope } from '@/lib/generator/use-generator-scope'
import { useDrizzleQuery } from '@/lib/hooks/use-drizzle-query'
import { useTranslation } from '@/lib/i18n'
import { differential } from '@/lib/powersync'
import { getUserName } from '@/lib/utils/get-user-name'

import { buildActivityItems } from './build-activity-items'

export type { ActivityItem } from './build-activity-items'

export function useActivityData(filter: Filter) {
  const { t } = useTranslation()
  const {
    userOrgs,
    isOrgsLoading,
    admin,
    userId,
    availableGenerators,
    effectiveScope,
    visibleGeneratorIds,
    setGeneratorScope
  } = useGeneratorScope()

  const { data: allSessions } = useDrizzleQuery(
    getAllGeneratorSessions(),
    differential()
  )
  const { data: allRecords } = useDrizzleQuery(
    getAllMaintenanceRecords(),
    differential()
  )
  const { data: allTemplates } = useDrizzleQuery(
    getAllMaintenanceTemplates(),
    differential()
  )
  const { data: users } = useDrizzleQuery(getAllUsers(), differential())

  const resolveUserName = (uid: string) => getUserName(users, uid)

  const items = buildActivityItems(
    allSessions,
    allRecords,
    allTemplates,
    availableGenerators,
    visibleGeneratorIds,
    filter,
    resolveUserName,
    ownerUserId => admin || ownerUserId === userId,
    t
  )

  return {
    userOrgs,
    isOrgsLoading,
    admin,
    userId: userId ?? '',
    items,
    availableGenerators,
    effectiveScope,
    setGeneratorScope
  }
}
