import { useEffect } from 'react'

import { useGeneratorListData } from '@/lib/generator/use-generator-list-data'
import { useSelectedOrg } from '@/lib/organization/use-selected-org'
import { useUserOrgs } from '@/lib/organization/use-user-orgs'
import { useLocalUser } from '@/lib/powersync'
import { MINUTE_MS, useNow } from '@/lib/utils/use-now'

import { buildHomeCarouselItems } from './build-home-carousel-items'

export function useHomeData() {
  const localUser = useLocalUser()
  const userId = localUser?.id ?? ''
  const { userOrgs, isAdmin, isOrgsLoading } = useUserOrgs()
  const { selectedOrgId } = useSelectedOrg()
  const { now, resample } = useNow()

  const {
    generators,
    allSessions,
    sessionsByGenerator,
    nextMaintenanceByGenerator,
    assignmentsByGenerator,
    users
  } = useGeneratorListData(now)

  const admin = isAdmin(selectedOrgId)

  const myActiveSession =
    allSessions.find(s => !s.stoppedAt && s.startedByUserId === userId) ?? null

  const items = buildHomeCarouselItems({
    generators,
    sessionsByGenerator,
    assignmentsByGenerator,
    nextMaintenanceByGenerator,
    myActiveSession,
    users,
    userId,
    admin,
    now
  })

  // Rest has to end on time, not on the next minute tick.
  const nextRestEnd = Math.min(
    ...items.map(item => item.statusInfo.restEndsAt?.getTime() ?? Infinity)
  )
  useEffect(() => {
    const delay = nextRestEnd - Date.now()
    if (delay > MINUTE_MS) return
    const timeout = setTimeout(resample, delay)
    return () => clearTimeout(timeout)
  }, [nextRestEnd, now, resample])

  return {
    userId,
    userOrgs,
    selectedOrgId,
    isOrgsLoading,
    admin,
    items
  }
}
