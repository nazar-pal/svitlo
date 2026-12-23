import { eq } from 'drizzle-orm'

import { generatorSessions } from '@/data/client/db-schema/generators'

import { setupMutationHarness } from './harness'
import {
  IDS,
  seedBaseScenario,
  seedAssignment,
  seedGenerator,
  seedActiveSession,
  seedStoppedSession
} from './seed'

const h = setupMutationHarness()
const {
  startSession,
  stopSession,
  deleteSession,
  updateSession,
  logManualSession
} = h.mutations.sessions

beforeEach(() => {
  seedBaseScenario(h.db)
  seedGenerator(h.db)
})

// Boundary-only tests for the PowerSync SQLite adapter layer. Full
// enumeration of rule branches (missing generator, already stopped, time
// ordering, future end time, etc.) lives in
// `src/data/shared/sessions/__tests__/sessions-test.ts` and runs against the
// pure policy. These tests verify the two things the pure policy cannot:
//   1. The happy path writes the expected row through the real SQLite
//      adapter + mutation helpers (newId, nowISO, column mapping).
//   2. On a representative rejection, the adapter performs no partial write
//      — the pre-check short-circuits before `db.insert/update/delete`.

describe('startSession', () => {
  it('inserts an active session row on success', async () => {
    const result = await startSession(IDS.adminUser, IDS.generator)
    expect(result.ok).toBe(true)

    const rows = h.db
      .select()
      .from(generatorSessions)
      .where(eq(generatorSessions.generatorId, IDS.generator))
      .all()
    expect(rows).toHaveLength(1)
    expect(rows[0].startedByUserId).toBe(IDS.adminUser)
    expect(rows[0].stoppedAt).toBeNull()
  })

  it('rejects outsider and does not create a session', async () => {
    const result = await startSession(IDS.outsiderUser, IDS.generator)
    expect(result.ok).toBe(false)

    const rows = h.db
      .select()
      .from(generatorSessions)
      .where(eq(generatorSessions.generatorId, IDS.generator))
      .all()
    expect(rows).toHaveLength(0)
  })
})

describe('stopSession', () => {
  it('updates stoppedAt and stoppedByUserId on success', async () => {
    seedActiveSession(h.db)
    const result = await stopSession(IDS.adminUser, IDS.session.active)
    expect(result.ok).toBe(true)

    const [session] = h.db
      .select()
      .from(generatorSessions)
      .where(eq(generatorSessions.id, IDS.session.active))
      .all()
    expect(session.stoppedAt).not.toBeNull()
    expect(session.stoppedByUserId).toBe(IDS.adminUser)
  })

  it('rejects outsider and leaves the session intact', async () => {
    seedActiveSession(h.db)
    const result = await stopSession(IDS.outsiderUser, IDS.session.active)
    expect(result.ok).toBe(false)

    const [session] = h.db
      .select()
      .from(generatorSessions)
      .where(eq(generatorSessions.id, IDS.session.active))
      .all()
    expect(session.stoppedAt).toBeNull()
  })
})

describe('deleteSession', () => {
  it('removes the row on success', async () => {
    seedStoppedSession(h.db)
    const result = await deleteSession(IDS.adminUser, IDS.session.stopped)
    expect(result.ok).toBe(true)

    const [row] = h.db
      .select()
      .from(generatorSessions)
      .where(eq(generatorSessions.id, IDS.session.stopped))
      .all()
    expect(row).toBeUndefined()
  })

  it('rejects outsider and leaves the session intact', async () => {
    seedStoppedSession(h.db)
    const result = await deleteSession(IDS.outsiderUser, IDS.session.stopped)
    expect(result.ok).toBe(false)

    const [row] = h.db
      .select()
      .from(generatorSessions)
      .where(eq(generatorSessions.id, IDS.session.stopped))
      .all()
    expect(row).toBeDefined()
  })
})

describe('runs logged by someone else', () => {
  beforeEach(() => {
    seedAssignment(h.db)
    seedStoppedSession(h.db) // logged by the admin
  })

  it('an assigned member can neither edit nor delete them', async () => {
    const rejected = {
      ok: false,
      error: { code: 'ONLY_OWNER_OR_ADMIN_CAN_MODIFY' }
    }
    expect(
      await updateSession(IDS.memberUser, IDS.session.stopped, {
        startedAt: '2026-01-15T08:00:00Z',
        stoppedAt: '2026-01-15T09:00:00Z'
      })
    ).toEqual(rejected)
    expect(await deleteSession(IDS.memberUser, IDS.session.stopped)).toEqual(
      rejected
    )

    expect(h.db.select().from(generatorSessions).all()).toMatchObject([
      { startedAt: '2026-01-15T10:00:00Z' }
    ])
  })

  it('the member who logged a run can delete it', async () => {
    h.db
      .update(generatorSessions)
      .set({ startedByUserId: IDS.memberUser })
      .run()
    const result = await deleteSession(IDS.memberUser, IDS.session.stopped)
    expect(result.ok).toBe(true)
  })
})

describe('updateSession', () => {
  it('updates startedAt and stoppedAt on success', async () => {
    seedStoppedSession(h.db)
    const result = await updateSession(IDS.adminUser, IDS.session.stopped, {
      startedAt: '2026-01-15T08:00:00Z',
      stoppedAt: '2026-01-15T10:00:00Z'
    })
    expect(result.ok).toBe(true)

    const [session] = h.db
      .select()
      .from(generatorSessions)
      .where(eq(generatorSessions.id, IDS.session.stopped))
      .all()
    expect(session.startedAt).toBe('2026-01-15T08:00:00Z')
    expect(session.stoppedAt).toBe('2026-01-15T10:00:00Z')
  })

  it('rejects outsider and leaves the session intact', async () => {
    seedStoppedSession(h.db)
    const result = await updateSession(IDS.outsiderUser, IDS.session.stopped, {
      startedAt: '2026-01-15T08:00:00Z',
      stoppedAt: '2026-01-15T09:00:00Z'
    })
    expect(result.ok).toBe(false)

    const [session] = h.db
      .select()
      .from(generatorSessions)
      .where(eq(generatorSessions.id, IDS.session.stopped))
      .all()
    expect(session.startedAt).toBe('2026-01-15T10:00:00Z')
    expect(session.stoppedAt).toBe('2026-01-15T12:00:00Z')
  })
})

describe('logManualSession', () => {
  it('inserts a completed session row on success', async () => {
    const result = await logManualSession(IDS.adminUser, {
      generatorId: IDS.generator,
      startedAt: '2026-01-15T08:00:00Z',
      stoppedAt: '2026-01-15T10:00:00Z'
    })
    expect(result.ok).toBe(true)

    const rows = h.db
      .select()
      .from(generatorSessions)
      .where(eq(generatorSessions.generatorId, IDS.generator))
      .all()
    expect(rows).toHaveLength(1)
    expect(rows[0].startedByUserId).toBe(IDS.adminUser)
    expect(rows[0].stoppedByUserId).toBe(IDS.adminUser)
    expect(rows[0].startedAt).toBe('2026-01-15T08:00:00Z')
    expect(rows[0].stoppedAt).toBe('2026-01-15T10:00:00Z')
  })

  it('rejects outsider and creates no session', async () => {
    const result = await logManualSession(IDS.outsiderUser, {
      generatorId: IDS.generator,
      startedAt: '2026-01-15T08:00:00Z',
      stoppedAt: '2026-01-15T10:00:00Z'
    })
    expect(result.ok).toBe(false)

    const rows = h.db
      .select()
      .from(generatorSessions)
      .where(eq(generatorSessions.generatorId, IDS.generator))
      .all()
    expect(rows).toHaveLength(0)
  })
})
