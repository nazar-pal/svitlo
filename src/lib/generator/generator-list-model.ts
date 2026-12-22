import { compareAsc, parseISO } from 'date-fns'

import type {
  Generator,
  GeneratorSession,
  GeneratorUserAssignment
} from '@/data/client/db-schema'
import type {
  MaintenanceRecord,
  MaintenanceTemplate
} from '@/data/client/db-schema/maintenance'
import {
  computeNextMaintenance,
  type NextMaintenanceCardInfo
} from '@/lib/maintenance/due'
import { groupBy } from '@/lib/utils/group-by'

interface GeneratorListInput {
  generators: readonly Generator[]
  allSessions: readonly GeneratorSession[]
  allTemplates: readonly MaintenanceTemplate[]
  allRecords: readonly MaintenanceRecord[]
  allAssignments: readonly GeneratorUserAssignment[]
  now: Date
}

interface GeneratorListModel {
  generators: readonly Generator[]
  allSessions: readonly GeneratorSession[]
  sessionsByGenerator: ReadonlyMap<string, GeneratorSession[]>
  assignmentsByGenerator: ReadonlyMap<string, GeneratorUserAssignment[]>
  nextMaintenanceByGenerator: ReadonlyMap<
    string,
    NextMaintenanceCardInfo | null
  >
}

/**
 * The generators query has no order, and a synced edit moves a row to its end.
 * Compared as dates because a local row and its synced copy can spell the same
 * timestamp differently.
 */
function byCreation(a: Generator, b: Generator): number {
  return (
    compareAsc(parseISO(a.createdAt), parseISO(b.createdAt)) ||
    a.id.localeCompare(b.id)
  )
}

export function buildGeneratorListModel(
  input: GeneratorListInput
): GeneratorListModel {
  const sessionsByGenerator = groupBy(input.allSessions, s => s.generatorId)
  const templatesByGenerator = groupBy(input.allTemplates, t => t.generatorId)
  const recordsByGenerator = groupBy(input.allRecords, r => r.generatorId)
  const assignmentsByGenerator = groupBy(
    input.allAssignments,
    a => a.generatorId
  )

  const nextMaintenanceByGenerator = new Map<
    string,
    NextMaintenanceCardInfo | null
  >()
  for (const gen of input.generators) {
    nextMaintenanceByGenerator.set(
      gen.id,
      computeNextMaintenance(
        templatesByGenerator.get(gen.id) ?? [],
        recordsByGenerator.get(gen.id) ?? [],
        sessionsByGenerator.get(gen.id) ?? [],
        input.now
      )
    )
  }

  return {
    generators: [...input.generators].sort(byCreation),
    allSessions: input.allSessions,
    sessionsByGenerator,
    assignmentsByGenerator,
    nextMaintenanceByGenerator
  }
}
