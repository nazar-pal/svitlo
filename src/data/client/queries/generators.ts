import { asc, desc, eq } from 'drizzle-orm'

import {
  generators,
  generatorSessions,
  generatorUserAssignments
} from '../db-schema'
import { db } from '@/lib/powersync/database'

// Reactive Drizzle builders for `useDrizzleQuery` subscriptions. Row-form
// awaited queries for the mutation path live in the fact registry
// (`@/data/client/registry.ts`) so async + reactive share one source of
// SQL per fact.

export function getGenerator(id: string) {
  return db.select().from(generators).where(eq(generators.id, id))
}

export function getGeneratorsByOrg(organizationId: string) {
  return db
    .select()
    .from(generators)
    .where(eq(generators.organizationId, organizationId))
    .orderBy(asc(generators.createdAt), asc(generators.id))
}

export function getAllGeneratorSessions() {
  return db.select().from(generatorSessions)
}

export function getGeneratorSession(id: string) {
  return db.select().from(generatorSessions).where(eq(generatorSessions.id, id))
}

export function getGeneratorSessions(generatorId: string) {
  return db
    .select()
    .from(generatorSessions)
    .where(eq(generatorSessions.generatorId, generatorId))
    .orderBy(desc(generatorSessions.startedAt))
}

export function getAllGeneratorAssignments() {
  return db.select().from(generatorUserAssignments)
}

export function getGeneratorAssignments(generatorId: string) {
  return db
    .select()
    .from(generatorUserAssignments)
    .where(eq(generatorUserAssignments.generatorId, generatorId))
}

export function getUserAssignments(userId: string) {
  return db
    .select()
    .from(generatorUserAssignments)
    .where(eq(generatorUserAssignments.userId, userId))
}
