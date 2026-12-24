import type {
  Generator,
  GeneratorSession
} from '@/data/client/db-schema/generators'
import type { MaintenanceRecord } from '@/data/client/db-schema/maintenance'
import type { Filter } from '@/lib/activity-filters'
import type { TFunction } from 'i18next'

jest.mock('@/lib/utils/time', () => ({
  formatDuration: (ms: number) => `${Math.round(ms / 3600000)}h`
}))

const { buildActivityItems } =
  require('../build-activity-items') as typeof import('../build-activity-items')

const T = '2026-01-15T12:00:00Z'

function makeSession(
  overrides: Partial<GeneratorSession> = {}
): GeneratorSession {
  return {
    id: 'sess-1',
    generatorId: 'gen-1',
    startedByUserId: 'user-1',
    stoppedByUserId: null,
    startedAt: '2026-01-15T10:00:00Z',
    stoppedAt: null,
    ...overrides
  }
}

function makeRecord(
  overrides: Partial<MaintenanceRecord> = {}
): MaintenanceRecord {
  return {
    id: 'rec-1',
    templateId: 'tmpl-1',
    generatorId: 'gen-1',
    performedByUserId: 'user-1',
    performedAt: '2026-01-15T11:00:00Z',
    notes: null,
    ...overrides
  }
}

function makeGenerator(overrides: Partial<Generator> = {}): Generator {
  return {
    id: 'gen-1',
    organizationId: 'org-1',
    title: 'Honda EU2200i',
    model: 'EU2200i',
    description: null,
    maxConsecutiveRunHours: 8,
    requiredRestHours: 4,
    runWarningThresholdPct: 80,
    createdAt: T,
    ...overrides
  }
}

const defaultTemplates = [{ id: 'tmpl-1', taskName: 'Oil change' }]
const defaultGenerators = [makeGenerator()]
const allVisible = new Set(['gen-1'])
const resolveName = () => 'Test User'
const t = ((key: string) => key) as TFunction

function build(
  sessions: GeneratorSession[],
  records: MaintenanceRecord[],
  filter: Filter = 'all',
  opts?: {
    templates?: { id: string; taskName: string }[]
    generators?: Generator[]
    visible?: Set<string>
    resolveName?: (uid: string) => string
    canModify?: (ownerUserId: string) => boolean
    t?: TFunction
  }
) {
  return buildActivityItems(
    sessions,
    records,
    opts?.templates ?? defaultTemplates,
    opts?.generators ?? defaultGenerators,
    opts?.visible ?? allVisible,
    filter,
    opts?.resolveName ?? resolveName,
    opts?.canModify ?? (() => true),
    opts?.t ?? t
  )
}

describe('buildActivityItems', () => {
  it('returns empty array for empty inputs', () => {
    expect(build([], [])).toEqual([])
  })

  it('returns session items sorted by timestamp desc', () => {
    const sessions = [
      makeSession({ id: 's1', startedAt: '2026-01-15T08:00:00Z' }),
      makeSession({ id: 's2', startedAt: '2026-01-15T10:00:00Z' })
    ]
    const items = build(sessions, [])
    expect(items).toHaveLength(2)
    expect(items[0].id).toBe('s2')
    expect(items[1].id).toBe('s1')
  })

  it('returns maintenance items sorted by timestamp desc', () => {
    const records = [
      makeRecord({ id: 'r1', performedAt: '2026-01-15T09:00:00Z' }),
      makeRecord({ id: 'r2', performedAt: '2026-01-15T11:00:00Z' })
    ]
    const items = build([], records)
    expect(items).toHaveLength(2)
    expect(items[0].id).toBe('r2')
    expect(items[1].id).toBe('r1')
  })

  it('interleaves sessions and maintenance sorted by timestamp desc', () => {
    const sessions = [
      makeSession({ id: 's1', startedAt: '2026-01-15T10:00:00Z' })
    ]
    const records = [
      makeRecord({ id: 'r1', performedAt: '2026-01-15T11:00:00Z' })
    ]
    const items = build(sessions, records)
    expect(items.map((i: { id: string }) => i.id)).toEqual(['r1', 's1'])
  })

  it('filter=sessions excludes maintenance', () => {
    const items = build([makeSession()], [makeRecord()], 'sessions')
    expect(items).toHaveLength(1)
    expect(items[0].type).toBe('session')
  })

  it('filter=maintenance excludes sessions', () => {
    const items = build([makeSession()], [makeRecord()], 'maintenance')
    expect(items).toHaveLength(1)
    expect(items[0].type).toBe('maintenance')
  })

  it('filters by visible generator IDs', () => {
    const items = build(
      [makeSession({ generatorId: 'gen-hidden' })],
      [makeRecord({ generatorId: 'gen-hidden' })],
      'all',
      { visible: new Set(['gen-1']) }
    )
    expect(items).toHaveLength(0)
  })

  it('in-progress session has isInProgress=true and i18n duration label', () => {
    const items = build([makeSession({ stoppedAt: null })], [])
    const item = items[0]
    expect(item.type).toBe('session')
    if (item.type !== 'session') throw new Error('expected session')
    expect(item.isInProgress).toBe(true)
    expect(item.duration).toBe('activity.inProgress')
  })

  it('completed session has isInProgress=false and computed duration', () => {
    const items = build(
      [
        makeSession({
          startedAt: '2026-01-15T10:00:00Z',
          stoppedAt: '2026-01-15T12:00:00Z',
          stoppedByUserId: 'user-1'
        })
      ],
      []
    )
    const item = items[0]
    expect(item.type).toBe('session')
    if (item.type !== 'session') throw new Error('expected session')
    expect(item.isInProgress).toBe(false)
    expect(item.duration).toBe('2h')
  })

  it('unknown generator falls back to i18n key', () => {
    const items = build([makeSession({ generatorId: 'gen-1' })], [], 'all', {
      generators: [],
      visible: new Set(['gen-1'])
    })
    expect(items[0].generatorTitle).toBe('activity.unknownGenerator')
  })

  it('unknown template falls back to i18n key', () => {
    const items = build([], [makeRecord({ templateId: 'missing' })], 'all', {
      templates: []
    })
    const item = items[0]
    expect(item.type).toBe('maintenance')
    if (item.type !== 'maintenance') throw new Error('expected maintenance')
    expect(item.templateName).toBe('activity.unknownTask')
  })

  it('calls resolveUserName with correct userId', () => {
    const resolve = jest.fn().mockReturnValue('Resolved')
    build(
      [makeSession({ startedByUserId: 'uid-session' })],
      [makeRecord({ performedByUserId: 'uid-record' })],
      'all',
      { resolveName: resolve }
    )
    expect(resolve).toHaveBeenCalledWith('uid-session')
    expect(resolve).toHaveBeenCalledWith('uid-record')
  })

  it('marks only finished entries the viewer may modify as editable', () => {
    const items = build(
      [
        makeSession({ id: 'mine', stoppedAt: '2026-01-15T10:30:00Z' }),
        makeSession({ id: 'mine-open' }),
        makeSession({
          id: 'theirs',
          startedByUserId: 'user-2',
          stoppedAt: '2026-01-15T10:30:00Z'
        })
      ],
      [
        makeRecord({ id: 'my-record' }),
        makeRecord({ id: 'their-record', performedByUserId: 'user-2' })
      ],
      'all',
      { canModify: ownerUserId => ownerUserId === 'user-1' }
    )

    expect(items.filter(i => i.canEdit).map(i => i.id)).toEqual([
      'my-record',
      'mine'
    ])
  })

  it('labels items with the translator it is given', () => {
    const items = build([makeSession()], [], 'all', {
      t: ((key: string) => `uk:${key}`) as TFunction
    })
    expect(items[0]).toMatchObject({ duration: 'uk:activity.inProgress' })
  })
})
