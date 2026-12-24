import { eq } from 'drizzle-orm'

import { generatorSessions } from '@/data/server/db-schema'

import { handleGeneratorSessions } from '../../handlers/sessions'
import { IDS, seedAssignment, seedSession } from '../seed-server'
import { setupServerHandlersFixture } from './fixture'

const fixture = setupServerHandlersFixture()

describe('handleGeneratorSessions', () => {
  // SECURITY: startedByUserId forced to caller
  it('insert: forces startedByUserId to caller', async () => {
    const newId = crypto.randomUUID()
    const result = await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'insert',
        id: newId,
        data: {
          generator_id: IDS.generator,
          started_by_user_id: IDS.outsider
        }
      })
    )
    expect(result.ok).toBe(true)
    const row = await fixture.testDb.db.query.generatorSessions.findFirst({
      where: eq(generatorSessions.id, newId)
    })
    expect(row!.startedByUserId).toBe(IDS.admin)
  })

  it('insert: user with access via assignment', async () => {
    await seedAssignment(fixture.testDb.db)
    const newId = crypto.randomUUID()
    const result = await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'insert',
        id: newId,
        userId: IDS.member,
        data: { generator_id: IDS.generator }
      })
    )
    expect(result.ok).toBe(true)
  })

  it('rejects outsider insert and creates no session', async () => {
    const result = await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'insert',
        userId: IDS.outsider,
        data: { generator_id: IDS.generator }
      })
    )
    expect(result.ok).toBe(false)

    const rows = await fixture.testDb.db
      .select()
      .from(generatorSessions)
      .where(eq(generatorSessions.generatorId, IDS.generator))
    expect(rows).toHaveLength(0)
  })

  it('update: session found, has access', async () => {
    await seedSession(fixture.testDb.db)
    const result = await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'update',
        id: IDS.session,
        data: {
          stopped_at: '2026-01-15T14:00:00Z',
          stopped_by_user_id: IDS.admin
        }
      })
    )
    expect(result.ok).toBe(true)
    const row = await fixture.testDb.db.query.generatorSessions.findFirst({
      where: eq(generatorSessions.id, IDS.session)
    })
    expect(row!.stoppedAt).toBeInstanceOf(Date)
  })

  it('update: session not found', async () => {
    const result = await handleGeneratorSessions(
      fixture.makeCtx({ op: 'update', id: crypto.randomUUID() })
    )
    expect(result.ok).toBe(false)
  })

  // SECURITY: stoppedByUserId is always forced to the calling user
  it('update: enforces stoppedByUserId to caller', async () => {
    await seedSession(fixture.testDb.db)
    await seedAssignment(fixture.testDb.db)
    await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'update',
        id: IDS.session,
        userId: IDS.member,
        data: {
          stopped_at: '2026-01-15T14:00:00Z',
          stopped_by_user_id: IDS.outsider
        }
      })
    )
    const row = await fixture.testDb.db.query.generatorSessions.findFirst({
      where: eq(generatorSessions.id, IDS.session)
    })
    expect(row!.stoppedByUserId).toBe(IDS.member)
  })

  // SECURITY: stopped_at string is converted to Date
  it('update: converts stopped_at string to Date', async () => {
    await seedSession(fixture.testDb.db)
    await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'update',
        id: IDS.session,
        data: { stopped_at: '2026-01-15T14:00:00Z' }
      })
    )
    const row = await fixture.testDb.db.query.generatorSessions.findFirst({
      where: eq(generatorSessions.id, IDS.session)
    })
    expect(row!.stoppedAt).toBeInstanceOf(Date)
    expect(row!.stoppedAt!.toISOString()).toBe('2026-01-15T14:00:00.000Z')
  })

  it('update: handles null stopped_at', async () => {
    await seedSession(fixture.testDb.db)
    await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'update',
        id: IDS.session,
        data: { stopped_at: null }
      })
    )
    const row = await fixture.testDb.db.query.generatorSessions.findFirst({
      where: eq(generatorSessions.id, IDS.session)
    })
    expect(row!.stoppedAt).toBeNull()
  })

  it('rejects outsider update and leaves the session intact', async () => {
    await seedSession(fixture.testDb.db)
    const result = await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'update',
        id: IDS.session,
        userId: IDS.outsider,
        data: { stopped_at: '2026-01-15T14:00:00Z' }
      })
    )
    expect(result.ok).toBe(false)

    const row = await fixture.testDb.db.query.generatorSessions.findFirst({
      where: eq(generatorSessions.id, IDS.session)
    })
    expect(row!.stoppedAt).toBeNull()
  })

  it('rejects outsider delete and leaves the session intact', async () => {
    await seedSession(fixture.testDb.db)
    const result = await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'delete',
        id: IDS.session,
        userId: IDS.outsider
      })
    )
    expect(result.ok).toBe(false)

    const row = await fixture.testDb.db.query.generatorSessions.findFirst({
      where: eq(generatorSessions.id, IDS.session)
    })
    expect(row).toBeDefined()
  })

  it("delete: admin can delete anyone's stopped session", async () => {
    await seedSession(fixture.testDb.db, IDS.member, {
      stoppedAt: new Date('2026-01-15T13:00:00Z')
    })
    const result = await handleGeneratorSessions(
      fixture.makeCtx({ op: 'delete', id: IDS.session })
    )
    expect(result.ok).toBe(true)

    const row = await fixture.testDb.db.query.generatorSessions.findFirst({
      where: eq(generatorSessions.id, IDS.session)
    })
    expect(row).toBeUndefined()
  })

  it('delete: non-admin can delete own stopped session', async () => {
    await seedSession(fixture.testDb.db, IDS.member, {
      stoppedAt: new Date('2026-01-15T13:00:00Z')
    })
    await seedAssignment(fixture.testDb.db)
    const result = await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'delete',
        id: IDS.session,
        userId: IDS.member
      })
    )
    expect(result.ok).toBe(true)

    const row = await fixture.testDb.db.query.generatorSessions.findFirst({
      where: eq(generatorSessions.id, IDS.session)
    })
    expect(row).toBeUndefined()
  })

  it("delete: non-admin cannot delete other's stopped session", async () => {
    await seedSession(fixture.testDb.db, IDS.admin, {
      stoppedAt: new Date('2026-01-15T13:00:00Z')
    })
    await seedAssignment(fixture.testDb.db)
    const result = await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'delete',
        id: IDS.session,
        userId: IDS.member
      })
    )
    expect(result.ok).toBe(false)
  })

  it('delete: rejects active session with CANNOT_DELETE_ACTIVE_SESSION', async () => {
    await seedSession(fixture.testDb.db)
    const result = await handleGeneratorSessions(
      fixture.makeCtx({ op: 'delete', id: IDS.session })
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toBe('CANNOT_DELETE_ACTIVE_SESSION')

    const row = await fixture.testDb.db.query.generatorSessions.findFirst({
      where: eq(generatorSessions.id, IDS.session)
    })
    expect(row).toBeDefined()
  })

  it('delete: already deleted returns ok', async () => {
    const result = await handleGeneratorSessions(
      fixture.makeCtx({ op: 'delete', id: crypto.randomUUID() })
    )
    expect(result.ok).toBe(true)
  })

  it('insert: second active session for same generator is rejected with GENERATOR_ALREADY_ACTIVE', async () => {
    await seedSession(fixture.testDb.db)
    const secondId = crypto.randomUUID()
    const result = await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'insert',
        id: secondId,
        data: { generator_id: IDS.generator }
      })
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toBe('GENERATOR_ALREADY_ACTIVE')

    const rows = await fixture.testDb.db
      .select()
      .from(generatorSessions)
      .where(eq(generatorSessions.generatorId, IDS.generator))
    expect(rows).toHaveLength(1)
    expect(rows[0].id).toBe(IDS.session)
  })

  it('insert: lost-ack replay of the same id by the same user returns ok', async () => {
    // PowerSync resends the same CRUD entry when a client never saw the
    // original upload ack. The replay must be treated as already-applied,
    // not recorded as a spurious GENERATOR_ALREADY_ACTIVE rejection.
    await seedSession(fixture.testDb.db)
    const result = await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'insert',
        id: IDS.session,
        data: { generator_id: IDS.generator }
      })
    )
    expect(result.ok).toBe(true)

    const rows = await fixture.testDb.db
      .select()
      .from(generatorSessions)
      .where(eq(generatorSessions.generatorId, IDS.generator))
    expect(rows).toHaveLength(1)
    expect(rows[0].id).toBe(IDS.session)
  })

  it('update: rejects stopping an already-stopped session with SESSION_ALREADY_STOPPED', async () => {
    await seedSession(fixture.testDb.db, IDS.admin, {
      stoppedAt: new Date('2026-01-15T13:00:00Z')
    })
    const result = await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'update',
        id: IDS.session,
        userId: IDS.member,
        data: {
          stopped_at: '2026-01-15T14:00:00Z',
          stopped_by_user_id: IDS.member
        }
      })
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toBe('SESSION_ALREADY_STOPPED')
  })

  it('update: rejects editing an active session with CANNOT_EDIT_ACTIVE_SESSION', async () => {
    await seedSession(fixture.testDb.db)
    const result = await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'update',
        id: IDS.session,
        data: {
          started_at: '2026-01-15T10:00:00Z',
          stopped_at: '2026-01-15T11:00:00Z'
        }
      })
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toBe('CANNOT_EDIT_ACTIVE_SESSION')
  })

  it('update: rejects editing a stopped session with START_BEFORE_END', async () => {
    await seedSession(fixture.testDb.db, IDS.admin, {
      stoppedAt: new Date('2026-01-15T13:00:00Z')
    })
    const result = await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'update',
        id: IDS.session,
        data: {
          started_at: '2026-01-15T11:00:00Z',
          stopped_at: '2026-01-15T11:00:00Z'
        }
      })
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toBe('START_BEFORE_END')
  })

  it('update: rejects editing a stopped session with END_TIME_IN_FUTURE', async () => {
    await seedSession(fixture.testDb.db, IDS.admin, {
      stoppedAt: new Date('2026-01-15T13:00:00Z')
    })
    const frozen = new Date('2026-01-15T12:00:00Z')
    const result = await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'update',
        id: IDS.session,
        data: {
          started_at: '2026-01-15T10:00:00Z',
          stopped_at: '2026-01-15T14:00:00Z'
        },
        now: () => frozen
      })
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toBe('END_TIME_IN_FUTURE')
  })

  it('update: rejects an unparseable time edit and leaves the row intact', async () => {
    await seedSession(fixture.testDb.db, IDS.admin, {
      stoppedAt: new Date('2026-01-15T13:00:00Z')
    })
    const before = await fixture.testDb.db.query.generatorSessions.findFirst({
      where: eq(generatorSessions.id, IDS.session)
    })
    const result = await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'update',
        id: IDS.session,
        data: {
          started_at: 'not-a-date',
          stopped_at: '2026-01-15T11:00:00Z'
        }
      })
    )
    expect(result.ok).toBe(false)
    const after = await fixture.testDb.db.query.generatorSessions.findFirst({
      where: eq(generatorSessions.id, IDS.session)
    })
    expect(after!.startedAt).toEqual(before!.startedAt)
    expect(after!.stoppedAt).toEqual(before!.stoppedAt)
  })

  it('update: rejects an unparseable stopped_at on the stop branch', async () => {
    await seedSession(fixture.testDb.db)
    const result = await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'update',
        id: IDS.session,
        data: { stopped_at: 'not-a-date', stopped_by_user_id: IDS.admin }
      })
    )
    expect(result.ok).toBe(false)
    const row = await fixture.testDb.db.query.generatorSessions.findFirst({
      where: eq(generatorSessions.id, IDS.session)
    })
    expect(row!.stoppedAt).toBeNull()
  })

  it('update: accepts editing a stopped session with valid times', async () => {
    await seedSession(fixture.testDb.db, IDS.admin, {
      stoppedAt: new Date('2026-01-15T13:00:00Z')
    })
    const result = await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'update',
        id: IDS.session,
        data: {
          started_at: '2026-01-15T09:00:00Z',
          stopped_at: '2026-01-15T11:00:00Z'
        }
      })
    )
    expect(result.ok).toBe(true)
    const row = await fixture.testDb.db.query.generatorSessions.findFirst({
      where: eq(generatorSessions.id, IDS.session)
    })
    expect(row!.startedAt.toISOString()).toBe('2026-01-15T09:00:00.000Z')
    expect(row!.stoppedAt!.toISOString()).toBe('2026-01-15T11:00:00.000Z')
  })

  // ── finished runs: inserted with stopped_at ────────────────────────────────

  const getSession = (id: string) =>
    fixture.testDb.db.query.generatorSessions.findFirst({
      where: eq(generatorSessions.id, id)
    })

  const NOW = new Date('2026-01-15T18:00:00Z')

  function insertFinishedRun(
    id: string,
    times: { started_at?: string; stopped_at: string }
  ) {
    return handleGeneratorSessions(
      fixture.makeCtx({
        op: 'insert',
        id,
        userId: IDS.member,
        now: () => NOW,
        data: {
          generator_id: IDS.generator,
          stopped_by_user_id: IDS.outsider,
          ...times
        }
      })
    )
  }

  it('insert: accepts a finished run while a colleague runs the generator', async () => {
    await seedAssignment(fixture.testDb.db)
    await seedSession(fixture.testDb.db)
    const id = crypto.randomUUID()
    const run = {
      started_at: '2026-01-15T08:00:00.000Z',
      stopped_at: '2026-01-15T10:00:00.000Z'
    }

    expect(await insertFinishedRun(id, run)).toEqual({ ok: true })
    expect(await insertFinishedRun(id, run)).toEqual({ ok: true })

    const rows = await fixture.testDb.db.select().from(generatorSessions)
    expect(rows).toHaveLength(2)
    expect(await getSession(id)).toMatchObject({
      startedByUserId: IDS.member,
      stoppedByUserId: IDS.member,
      startedAt: new Date(run.started_at),
      stoppedAt: new Date(run.stopped_at)
    })
  })

  it('insert: stores a finished run that overlaps another one', async () => {
    await seedAssignment(fixture.testDb.db)
    await seedSession(fixture.testDb.db, IDS.admin, {
      stoppedAt: new Date('2026-01-15T14:00:00Z')
    })
    expect(
      await insertFinishedRun(crypto.randomUUID(), {
        started_at: '2026-01-15T13:00:00Z',
        stopped_at: '2026-01-15T15:00:00Z'
      })
    ).toEqual({ ok: true })
  })

  it('insert: rejects a finished run without a start', async () => {
    await seedAssignment(fixture.testDb.db)
    const id = crypto.randomUUID()
    expect(
      await insertFinishedRun(id, { stopped_at: '2026-01-15T09:00:00Z' })
    ).toEqual({ ok: false, error: 'Invalid started_at' })
    expect(await getSession(id)).toBeUndefined()
  })

  // The phone's clock was wrong, or was corrected during the run.
  it.each([
    {
      name: 'a stop in the future',
      sent: ['2026-01-15T16:00:00Z', '2026-01-15T18:10:00Z'],
      stored: ['2026-01-15T16:00:00Z', '2026-01-15T18:00:00Z']
    },
    {
      name: 'a whole run in the future',
      sent: ['2026-01-15T18:10:00Z', '2026-01-15T18:20:00Z'],
      stored: ['2026-01-15T18:00:00Z', '2026-01-15T18:00:00Z']
    },
    {
      name: 'a stop before the start',
      sent: ['2026-01-15T10:00:00Z', '2026-01-15T09:00:00Z'],
      stored: ['2026-01-15T10:00:00Z', '2026-01-15T10:00:00Z']
    }
  ])(
    'insert: moves $name into the possible range',
    async ({ sent, stored }) => {
      await seedAssignment(fixture.testDb.db)
      const id = crypto.randomUUID()
      expect(
        await insertFinishedRun(id, {
          started_at: sent[0],
          stopped_at: sent[1]
        })
      ).toEqual({ ok: true })
      expect(await getSession(id)).toMatchObject({
        startedAt: new Date(stored[0]),
        stoppedAt: new Date(stored[1])
      })
    }
  )

  it('insert: rejects a finished run without access, whatever its times', async () => {
    const id = crypto.randomUUID()
    expect(
      await insertFinishedRun(id, {
        started_at: '2026-01-15T10:00:00Z',
        stopped_at: '2026-01-15T09:00:00Z'
      })
    ).toEqual({ ok: false, error: 'NOT_AUTHORIZED_FOR_GENERATOR' })
    expect(await getSession(id)).toBeUndefined()
  })

  it('replays the queued stop and edit after they were folded into the insert', async () => {
    await seedAssignment(fixture.testDb.db)
    await seedSession(fixture.testDb.db)
    const id = crypto.randomUUID()
    const edited = {
      started_at: '2026-01-15T08:30:00.000Z',
      stopped_at: '2026-01-15T10:00:00.000Z'
    }
    const update = (data: Record<string, unknown>) =>
      handleGeneratorSessions(
        fixture.makeCtx({ op: 'update', id, userId: IDS.member, data })
      )

    expect(await insertFinishedRun(id, edited)).toEqual({ ok: true })
    expect(
      await update({
        stopped_at: edited.stopped_at,
        stopped_by_user_id: IDS.member
      })
    ).toEqual({ ok: true })
    expect(await update({ started_at: edited.started_at })).toEqual({
      ok: true
    })

    expect(await getSession(id)).toMatchObject({
      startedAt: new Date(edited.started_at),
      stoppedAt: new Date(edited.stopped_at)
    })
  })

  // ── open runs ──────────────────────────────────────────────────────────────

  it.each([
    {
      name: 'moves a start in the future back to now',
      startedAt: '2026-01-15T21:00:00Z',
      stored: NOW
    },
    {
      name: 'keeps the start of a run that was uploaded later',
      startedAt: '2026-01-15T10:00:00Z',
      stored: new Date('2026-01-15T10:00:00Z')
    }
  ])('insert: $name', async ({ startedAt, stored }) => {
    const id = crypto.randomUUID()
    const result = await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'insert',
        id,
        now: () => NOW,
        data: { generator_id: IDS.generator, started_at: startedAt }
      })
    )
    expect(result.ok).toBe(true)
    expect(await getSession(id)).toMatchObject({
      startedAt: stored,
      stoppedAt: null,
      stoppedByUserId: null
    })
  })

  it('insert: reports the start that loses a race instead of dropping it', async () => {
    await seedSession(fixture.testDb.db)
    const ctx = fixture.makeCtx({
      op: 'insert',
      data: { generator_id: IDS.generator }
    })
    // Both requests read "no open session" before either insert committed.
    jest
      .spyOn(ctx.checks.sessions, 'startSession')
      .mockResolvedValue({ ok: true })

    expect(await handleGeneratorSessions(ctx)).toEqual({
      ok: false,
      error: 'GENERATOR_ALREADY_ACTIVE'
    })
    const rows = await fixture.testDb.db.select().from(generatorSessions)
    expect(rows).toMatchObject([{ id: IDS.session }])
  })

  it.each(['before', 'after'])(
    'insert: accepts a retry when the first upload is stored just %s the check',
    async moment => {
      const makeStartCtx = () =>
        fixture.makeCtx({
          op: 'insert',
          id: IDS.session,
          data: { generator_id: IDS.generator }
        })
      const storeFirstUpload = async () =>
        expect(await handleGeneratorSessions(makeStartCtx())).toEqual({
          ok: true
        })
      const retry = makeStartCtx()
      const { startSession } = retry.checks.sessions
      jest
        .spyOn(retry.checks.sessions, 'startSession')
        .mockImplementation(async args => {
          if (moment === 'before') await storeFirstUpload()
          const result = await startSession(args)
          if (moment === 'after') await storeFirstUpload()
          return result
        })

      expect(await handleGeneratorSessions(retry)).toEqual({ ok: true })
      const rows = await fixture.testDb.db.select().from(generatorSessions)
      expect(rows).toHaveLength(1)
    }
  )

  it("insert: rejects the id of a colleague's session and leaves it intact", async () => {
    await seedAssignment(fixture.testDb.db)
    await seedSession(fixture.testDb.db)
    const before = await getSession(IDS.session)

    expect(
      await insertFinishedRun(IDS.session, {
        started_at: '2026-01-15T13:00:00Z',
        stopped_at: '2026-01-15T14:00:00Z'
      })
    ).toEqual({ ok: false, error: 'Session id already in use' })
    expect(await getSession(IDS.session)).toEqual(before)
  })

  // ── stops ──────────────────────────────────────────────────────────────────

  const makeStopCtx = (stoppedAt: string, userId: string = IDS.admin) =>
    fixture.makeCtx({
      op: 'update',
      id: IDS.session,
      userId,
      now: () => NOW,
      data: { stopped_at: stoppedAt, stopped_by_user_id: userId }
    })

  const stop = (stoppedAt: string, userId?: string) =>
    handleGeneratorSessions(makeStopCtx(stoppedAt, userId))

  it('update: a lost-ack replay of a stop returns ok', async () => {
    await seedSession(fixture.testDb.db)
    expect(await stop('2026-01-15T14:00:00Z')).toEqual({ ok: true })
    expect(await stop('2026-01-15T14:00:00Z')).toEqual({ ok: true })
  })

  it.each(['before', 'after'])(
    'update: accepts a retry when the first upload is stored just %s the check',
    async moment => {
      await seedSession(fixture.testDb.db)
      const stoppedAt = '2026-01-15T14:00:00Z'
      const storeFirstUpload = async () =>
        expect(await stop(stoppedAt)).toEqual({ ok: true })
      const retry = makeStopCtx(stoppedAt)
      const { stopSession } = retry.checks.sessions
      jest
        .spyOn(retry.checks.sessions, 'stopSession')
        .mockImplementation(async args => {
          if (moment === 'before') await storeFirstUpload()
          const result = await stopSession(args)
          if (moment === 'after') await storeFirstUpload()
          return result
        })

      expect(await handleGeneratorSessions(retry)).toEqual({ ok: true })
      expect(await getSession(IDS.session)).toMatchObject({
        stoppedAt: new Date(stoppedAt),
        stoppedByUserId: IDS.admin
      })
    }
  )

  it("update: a late stop does not overwrite a colleague's stop", async () => {
    await seedAssignment(fixture.testDb.db)
    await seedSession(fixture.testDb.db)
    await stop('2026-01-15T14:00:00Z')

    expect(await stop('2026-01-15T16:00:00Z', IDS.member)).toEqual({
      ok: false,
      error: 'SESSION_ALREADY_STOPPED'
    })
    expect(await getSession(IDS.session)).toMatchObject({
      stoppedAt: new Date('2026-01-15T14:00:00Z'),
      stoppedByUserId: IDS.admin
    })
  })

  it('update: reports the stop that loses a race and keeps the first one', async () => {
    await seedAssignment(fixture.testDb.db)
    await seedSession(fixture.testDb.db)
    const ctx = makeStopCtx('2026-01-15T16:00:00Z', IDS.member)
    // Both requests read an open session before either stop was stored.
    jest
      .spyOn(ctx.checks.sessions, 'stopSession')
      .mockImplementation(async () => {
        await stop('2026-01-15T14:00:00Z')
        return { ok: true }
      })

    expect(await handleGeneratorSessions(ctx)).toEqual({
      ok: false,
      error: 'SESSION_ALREADY_STOPPED'
    })
    expect(await getSession(IDS.session)).toMatchObject({
      stoppedAt: new Date('2026-01-15T14:00:00Z'),
      stoppedByUserId: IDS.admin
    })
  })

  it.each([
    ['before the start', '2026-01-15T11:55:00Z', '2026-01-15T12:00:00Z'],
    ['in the future', '2099-01-01T00:00:00Z', NOW.toISOString()]
  ])(
    'update: moves a stop %s into the possible range',
    async (_name, sent, stored) => {
      await seedSession(fixture.testDb.db)
      expect(await stop(sent)).toEqual({ ok: true })
      expect((await getSession(IDS.session))!.stoppedAt).toEqual(
        new Date(stored)
      )
    }
  )

  // ── edits: PowerSync uploads only the changed columns ──────────────────────

  it.each([
    [
      { started_at: '2026-01-15T11:00:00.000Z' },
      '2026-01-15T11:00:00.000Z',
      '2026-01-15T13:00:00.000Z'
    ],
    [
      { stopped_at: '2026-01-15T14:00:00.000Z' },
      '2026-01-15T12:00:00.000Z',
      '2026-01-15T14:00:00.000Z'
    ]
  ])(
    'update: merges an edit of one time with the stored row (%o)',
    async (data, startedAt, stoppedAt) => {
      await seedSession(fixture.testDb.db, IDS.admin, {
        stoppedAt: new Date('2026-01-15T13:00:00Z')
      })
      const result = await handleGeneratorSessions(
        fixture.makeCtx({ op: 'update', id: IDS.session, data })
      )
      expect(result).toEqual({ ok: true })
      expect(await getSession(IDS.session)).toMatchObject({
        startedAt: new Date(startedAt),
        stoppedAt: new Date(stoppedAt),
        stoppedByUserId: IDS.admin
      })
    }
  )

  it('update: validates an edit of one time against the stored one', async () => {
    await seedSession(fixture.testDb.db, IDS.admin, {
      stoppedAt: new Date('2026-01-15T13:00:00Z')
    })
    const result = await handleGeneratorSessions(
      fixture.makeCtx({
        op: 'update',
        id: IDS.session,
        data: { started_at: '2026-01-15T13:30:00.000Z' }
      })
    )
    expect(result).toEqual({ ok: false, error: 'START_BEFORE_END' })
  })

  it.each([
    { stoppedAt: '2026-01-15T18:04:00Z', expected: { ok: true } },
    {
      stoppedAt: '2026-01-15T18:06:00Z',
      expected: { ok: false, error: 'END_TIME_IN_FUTURE' }
    }
  ])(
    'update: tolerates a phone clock up to 5 minutes ahead ($stoppedAt)',
    async ({ stoppedAt, expected }) => {
      await seedSession(fixture.testDb.db, IDS.admin, {
        stoppedAt: new Date('2026-01-15T13:00:00Z')
      })
      const result = await handleGeneratorSessions(
        fixture.makeCtx({
          op: 'update',
          id: IDS.session,
          now: () => NOW,
          data: { stopped_at: stoppedAt }
        })
      )
      expect(result).toEqual(expected)
    }
  )

  it.each([
    { owner: 'admin', startedBy: IDS.admin, ok: false },
    { owner: 'the member', startedBy: IDS.member, ok: true }
  ])(
    'update: member editing a run of $owner → ok: $ok',
    async ({ startedBy, ok }) => {
      await seedAssignment(fixture.testDb.db)
      await seedSession(fixture.testDb.db, startedBy, {
        stoppedAt: new Date('2026-01-15T13:00:00Z')
      })
      const result = await handleGeneratorSessions(
        fixture.makeCtx({
          op: 'update',
          id: IDS.session,
          userId: IDS.member,
          data: { stopped_at: '2026-01-15T12:01:00Z' }
        })
      )
      expect(result.ok).toBe(ok)
      expect((await getSession(IDS.session))!.stoppedAt).toEqual(
        new Date(ok ? '2026-01-15T12:01:00Z' : '2026-01-15T13:00:00Z')
      )
    }
  )
})
