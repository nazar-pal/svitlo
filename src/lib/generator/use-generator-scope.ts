import { useState } from 'react'

import { getGeneratorsByOrg, getUserAssignments } from '@/data/client/queries'
import { useDrizzleQuery } from '@/lib/hooks/use-drizzle-query'
import { useSelectedOrg } from '@/lib/organization/use-selected-org'
import { useUserOrgs } from '@/lib/organization/use-user-orgs'
import { differential, useLocalUserId } from '@/lib/powersync'

export function useGeneratorScope() {
  const [generatorScope, setGeneratorScope] = useState<string | null>(null)
  const { selectedOrgId } = useSelectedOrg()
  const [prevOrgId, setPrevOrgId] = useState(selectedOrgId)

  // Reset filter when switching orgs
  if (prevOrgId !== selectedOrgId) {
    setPrevOrgId(selectedOrgId)
    setGeneratorScope(null)
  }
  const { userOrgs, isAdmin, isOrgsLoading } = useUserOrgs()
  const userId = useLocalUserId()
  const admin = isAdmin(selectedOrgId)

  const { data: generators } = useDrizzleQuery(
    selectedOrgId ? getGeneratorsByOrg(selectedOrgId) : undefined,
    differential()
  )

  const { data: myAssignments } = useDrizzleQuery(
    userId ? getUserAssignments(userId) : undefined,
    differential()
  )

  const orgGeneratorIds = new Set(generators.map(g => g.id))
  const myGeneratorIds = new Set(
    myAssignments
      .filter(a => orgGeneratorIds.has(a.generatorId))
      .map(a => a.generatorId)
  )

  const availableGenerators = admin
    ? generators
    : generators.filter(g => myGeneratorIds.has(g.id))

  // A filtered generator can be deleted or unassigned while it is selected.
  // The filter menu is hidden with one generator left, so fall back here.
  const isScopeAvailable =
    availableGenerators.length > 1 &&
    (generatorScope === 'my' ||
      (generatorScope === 'org' && admin) ||
      availableGenerators.some(g => g.id === generatorScope))
  const defaultScope = admin ? 'org' : 'my'
  const effectiveScope =
    generatorScope !== null && isScopeAvailable ? generatorScope : defaultScope

  const visibleGeneratorIds =
    effectiveScope === 'org'
      ? orgGeneratorIds
      : effectiveScope === 'my'
        ? myGeneratorIds
        : new Set([effectiveScope])

  return {
    userOrgs,
    isOrgsLoading,
    admin,
    userId,
    availableGenerators,
    effectiveScope,
    visibleGeneratorIds,
    setGeneratorScope
  }
}
