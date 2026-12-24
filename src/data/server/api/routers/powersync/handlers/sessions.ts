import { and, eq, isNull } from 'drizzle-orm'

import { generatorSessions } from '@/data/server/db-schema'

import { replayShieldNotFound } from './replay'
import { transformSyncRow } from '../transform'
import {
  earlierOf,
  fail,
  isParseableDateString,
  ok,
  withClockSkew,
  type Insert,
  type MutationResult,
  type TableHandler,
  type WriteContext
} from './types'

export const handleGeneratorSessions: TableHandler = async ctx => {
  switch (ctx.op) {
    case 'insert':
      return insertSession(ctx)
    case 'update':
      return updateSession(ctx)
    case 'delete':
      return deleteSession(ctx)
    default:
      throw new Error(`Unhandled op: ${ctx.op satisfies never}`)
  }
}

async function insertSession(ctx: WriteContext): Promise<MutationResult> {
  const { db, userId, id, data, checks } = ctx
  const values = transformSyncRow(generatorSessions, data)
  const generatorId = values.generatorId as string

  // Replay path: the id is generated on the caller's device, so a row the
  // caller started under it is this same write, already applied. An earlier
  // upload may store it at any moment, so a start that is refused looks again.
  const findStoredResult = async () => {
    const stored = await db.query.generatorSessions.findFirst({
      where: eq(generatorSessions.id, id),
      columns: { startedByUserId: true }
    })
    if (!stored) return null
    return stored.startedByUserId === userId
      ? ok
      : fail('Session id already in use')
  }
  const storedResult = await findStoredResult()
  if (storedResult) return storedResult

  // A row that arrives with `stopped_at` is a finished run: logged by hand,
  // or started and stopped offline. It never competes with the open session.
  if (values.stoppedAt) {
    if (!values.startedAt) return fail('Invalid started_at')
    // The phone's clock may be wrong or have moved during the run. Rejecting
    // would lose the run, so fit its times into the past as `stopSession` does.
    const now = ctx.now()
    values.startedAt = earlierOf(values.startedAt, now)
    values.stoppedAt = stopWithin(values.startedAt, values.stoppedAt, now)

    const result = await checks.sessions.logManualSession({
      userId,
      generatorId,
      startedAt: values.startedAt.toISOString(),
      stoppedAt: values.stoppedAt.toISOString(),
      now
    })
    // Only a run squeezed to zero length can still fail this rule.
    if (!result.ok && result.code !== 'START_BEFORE_END')
      return fail(result.code)
  } else {
    const result = await checks.sessions.startSession({ userId, generatorId })
    if (!result.ok) return (await findStoredResult()) ?? fail(result.code)
    values.startedAt = earlierOf(values.startedAt ?? ctx.now(), ctx.now())
  }

  const inserted = await db
    .insert(generatorSessions)
    .values({
      ...values,
      id,
      startedByUserId: userId,
      stoppedByUserId: values.stoppedAt ? userId : null
    } as Insert<typeof generatorSessions>)
    .onConflictDoNothing()
    .returning({ id: generatorSessions.id })
  if (inserted.length > 0) return ok

  // Either this same write or a colleague's start was stored a moment earlier.
  return (await findStoredResult()) ?? fail('GENERATOR_ALREADY_ACTIVE')
}

function stopWithin(startedAt: Date, stoppedAt: Date, now: Date): Date {
  const pastStop = earlierOf(stoppedAt, now)
  return pastStop < startedAt ? startedAt : pastStop
}

// PowerSync uploads only the columns whose value changed, so an edit may carry
// one time or both, while a stop always carries `stopped_by_user_id` (it was
// null before).
async function updateSession(ctx: WriteContext): Promise<MutationResult> {
  const { db, id, data } = ctx
  const session = await db.query.generatorSessions.findFirst({
    where: eq(generatorSessions.id, id),
    columns: { startedAt: true, stoppedAt: true }
  })
  if (!session) return fail('SESSION_NOT_FOUND')

  const isStop =
    'stopped_by_user_id' in data ||
    (session.stoppedAt === null && !('started_at' in data))
  return isStop ? stopSession(ctx, session) : editSessionTimes(ctx, session)
}

interface StoredSession {
  startedAt: Date
  stoppedAt: Date | null
}

async function stopSession(
  { db, userId, id, data, checks, now }: WriteContext,
  session: StoredSession
): Promise<MutationResult> {
  // Replay path: the caller's stop is already stored, by another upload of this
  // write or folded into the insert. Its time may have been edited since.
  const alreadyStoppedResult = async () => {
    const stored = await db.query.generatorSessions.findFirst({
      where: eq(generatorSessions.id, id),
      columns: { stoppedByUserId: true }
    })
    return stored?.stoppedByUserId === userId
      ? ok
      : fail('SESSION_ALREADY_STOPPED')
  }

  const result = await checks.sessions.stopSession({ userId, sessionId: id })
  if (!result.ok)
    return result.code === 'SESSION_ALREADY_STOPPED'
      ? alreadyStoppedResult()
      : fail(result.code)

  if (data.stopped_at == null) return ok
  if (!isParseableDateString(data.stopped_at)) return fail('Invalid stopped_at')

  // The two phones' clocks may disagree. Rejecting would leave the generator
  // running for everyone, so move the stop into [started_at, now] instead.
  const stopped = await db
    .update(generatorSessions)
    .set({
      stoppedAt: stopWithin(
        session.startedAt,
        new Date(data.stopped_at),
        now()
      ),
      stoppedByUserId: userId
    })
    .where(
      and(eq(generatorSessions.id, id), isNull(generatorSessions.stoppedAt))
    )
    .returning({ id: generatorSessions.id })
  return stopped.length > 0 ? ok : alreadyStoppedResult()
}

async function editSessionTimes(
  { db, userId, id, data, checks, now }: WriteContext,
  session: StoredSession
): Promise<MutationResult> {
  if (session.stoppedAt === null) return fail('CANNOT_EDIT_ACTIVE_SESSION')

  const { started_at: startedAt = session.startedAt.toISOString() } = data
  const { stopped_at: stoppedAt = session.stoppedAt.toISOString() } = data
  if (!isParseableDateString(startedAt) || !isParseableDateString(stoppedAt))
    return fail('Invalid session times')

  const result = await checks.sessions.updateSession({
    userId,
    sessionId: id,
    startedAt,
    stoppedAt,
    now: withClockSkew(now())
  })
  if (!result.ok) return fail(result.code)

  await db
    .update(generatorSessions)
    .set({ startedAt: new Date(startedAt), stoppedAt: new Date(stoppedAt) })
    .where(eq(generatorSessions.id, id))
  return ok
}

async function deleteSession({
  db,
  userId,
  id,
  checks
}: WriteContext): Promise<MutationResult> {
  const shielded = replayShieldNotFound(
    await checks.sessions.deleteSession({ userId, sessionId: id }),
    'SESSION_NOT_FOUND'
  )
  if (shielded.status === 'consume') return shielded.result

  await db.delete(generatorSessions).where(eq(generatorSessions.id, id))
  return ok
}
