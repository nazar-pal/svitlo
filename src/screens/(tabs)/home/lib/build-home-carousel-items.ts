import type {
  Generator,
  GeneratorSession,
  GeneratorUserAssignment
} from '@/data/client/db-schema/generators'
import { canAccessGenerator } from '@/data/shared/authz/policy'
import {
  computeGeneratorStatus,
  computeLifetimeHours
} from '@/lib/generator/status'
import type { NextMaintenanceCardInfo } from '@/lib/maintenance/due'
import { getUserName } from '@/lib/utils/get-user-name'

import type { HeroCardItem } from '../components/hero-card'

export interface BuildHomeCarouselItemsInput {
  generators: readonly Generator[]
  sessionsByGenerator: ReadonlyMap<string, readonly GeneratorSession[]>
  assignmentsByGenerator: ReadonlyMap<
    string,
    readonly GeneratorUserAssignment[]
  >
  nextMaintenanceByGenerator: ReadonlyMap<
    string,
    NextMaintenanceCardInfo | null
  >
  users: readonly { id: string; name: string }[]
  userId: string
  admin: boolean
  now: Date
}

export function buildHomeCarouselItems(
  input: BuildHomeCarouselItemsInput
): HeroCardItem[] {
  const {
    generators,
    sessionsByGenerator,
    assignmentsByGenerator,
    nextMaintenanceByGenerator,
    users,
    userId,
    admin,
    now
  } = input

  return generators.map(g => {
    const sessions = sessionsByGenerator.get(g.id) ?? []
    const assignments = assignmentsByGenerator.get(g.id) ?? []
    const statusInfo = computeGeneratorStatus(g, sessions, now)
    return {
      generator: g,
      statusInfo,
      nextMaintenance: nextMaintenanceByGenerator.get(g.id) ?? null,
      canOperate: canAccessGenerator(
        userId,
        admin ? userId : null,
        assignments.some(a => a.userId === userId)
      ),
      isMyActiveSession: statusInfo.openSession?.startedByUserId === userId,
      lifetimeHours: computeLifetimeHours(sessions, now),
      assignedUserNames: admin
        ? assignments.map(a => getUserName(users, a.userId))
        : []
    }
  })
}
