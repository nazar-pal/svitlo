import type {
  Generator,
  GeneratorSession,
  GeneratorUserAssignment
} from '@/data/client/db-schema/generators'
import type { NextMaintenanceCardInfo } from '@/lib/maintenance/due'

jest.mock('@/lib/i18n', () => ({ t: (key: string) => key }))

const { buildHomeCarouselItems } =
  require('../build-home-carousel-items') as typeof import('../build-home-carousel-items')

function makeGenerator(overrides: Partial<Generator> = {}): Generator {
  return {
    id: 'gen-1',
    organizationId: 'org-1',
    title: 'Gen 1',
    model: 'Model A',
    description: null,
    maxConsecutiveRunHours: 8,
    requiredRestHours: 1,
    runWarningThresholdPct: 80,
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides
  }
}

function makeSession(
  overrides: Partial<GeneratorSession> = {}
): GeneratorSession {
  return {
    id: 'sess-1',
    generatorId: 'gen-1',
    startedByUserId: 'user-1',
    stoppedByUserId: 'user-1',
    startedAt: '2026-01-15T10:00:00Z',
    stoppedAt: '2026-01-15T11:00:00Z',
    ...overrides
  }
}

function makeAssignment(
  overrides: Partial<GeneratorUserAssignment> = {}
): GeneratorUserAssignment {
  return {
    id: 'asg-1',
    generatorId: 'gen-1',
    userId: 'user-1',
    assignedAt: '2026-01-01T00:00:00Z',
    ...overrides
  }
}

const NOW = new Date('2026-02-01T00:00:00Z')

const USERS = [
  { id: 'user-1', name: 'Alice' },
  { id: 'user-2', name: 'Bob' }
]

describe('buildHomeCarouselItems', () => {
  it('returns [] for empty generators', () => {
    const result = buildHomeCarouselItems({
      generators: [],
      sessionsByGenerator: new Map(),
      assignmentsByGenerator: new Map(),
      nextMaintenanceByGenerator: new Map(),
      users: USERS,
      admin: true,
      userId: 'user-1',
      now: NOW
    })
    expect(result).toEqual([])
  })

  it('admin=true maps assignedUserNames in assignment order', () => {
    const g = makeGenerator()
    const result = buildHomeCarouselItems({
      generators: [g],
      sessionsByGenerator: new Map(),
      assignmentsByGenerator: new Map([
        [
          g.id,
          [
            makeAssignment({ id: 'asg-a', userId: 'user-2' }),
            makeAssignment({ id: 'asg-b', userId: 'user-1' })
          ]
        ]
      ]),
      nextMaintenanceByGenerator: new Map(),
      users: USERS,
      admin: true,
      userId: 'user-1',
      now: NOW
    })
    expect(result[0].assignedUserNames).toEqual(['Bob', 'Alice'])
  })

  it('admin=false returns [] regardless of assignments', () => {
    const g = makeGenerator()
    const result = buildHomeCarouselItems({
      generators: [g],
      sessionsByGenerator: new Map(),
      assignmentsByGenerator: new Map([
        [
          g.id,
          [
            makeAssignment({ id: 'asg-a', userId: 'user-1' }),
            makeAssignment({ id: 'asg-b', userId: 'user-2' })
          ]
        ]
      ]),
      nextMaintenanceByGenerator: new Map(),
      users: USERS,
      admin: false,
      userId: 'user-1',
      now: NOW
    })
    expect(result[0].assignedUserNames).toEqual([])
  })

  it('missing user in users falls back to common.unknown', () => {
    const g = makeGenerator()
    const result = buildHomeCarouselItems({
      generators: [g],
      sessionsByGenerator: new Map(),
      assignmentsByGenerator: new Map([
        [g.id, [makeAssignment({ userId: 'ghost' })]]
      ]),
      nextMaintenanceByGenerator: new Map(),
      users: USERS,
      admin: true,
      userId: 'user-1',
      now: NOW
    })
    expect(result[0].assignedUserNames).toEqual(['common.unknown'])
  })

  it('marks every card whose open run the user started', () => {
    const open = (generatorId: string, startedByUserId: string) =>
      makeSession({
        id: `open-${generatorId}`,
        generatorId,
        startedByUserId,
        stoppedAt: null,
        stoppedByUserId: null
      })
    const result = buildHomeCarouselItems({
      generators: ['gen-1', 'gen-2', 'gen-3', 'gen-4'].map(id =>
        makeGenerator({ id })
      ),
      sessionsByGenerator: new Map([
        ['gen-1', [open('gen-1', 'user-1')]],
        ['gen-2', [open('gen-2', 'user-2')]],
        ['gen-3', [open('gen-3', 'user-1')]],
        ['gen-4', [makeSession({ generatorId: 'gen-4' })]]
      ]),
      assignmentsByGenerator: new Map(),
      nextMaintenanceByGenerator: new Map(),
      users: USERS,
      admin: false,
      userId: 'user-1',
      now: NOW
    })
    expect(result.map(i => i.isMyActiveSession)).toEqual([
      true,
      false,
      true,
      false
    ])
  })

  it('nextMaintenanceByGenerator hit returns the map value', () => {
    const g = makeGenerator()
    const info: NextMaintenanceCardInfo = {
      templateId: 'tmpl-1',
      taskName: 'Oil change',
      urgency: 'due_soon',
      hoursRemaining: 5,
      daysRemaining: null
    }
    const result = buildHomeCarouselItems({
      generators: [g],
      sessionsByGenerator: new Map(),
      assignmentsByGenerator: new Map(),
      nextMaintenanceByGenerator: new Map([[g.id, info]]),
      users: USERS,
      admin: false,
      userId: 'user-1',
      now: NOW
    })
    expect(result[0].nextMaintenance).toBe(info)
  })

  it('nextMaintenanceByGenerator miss returns null', () => {
    const g = makeGenerator()
    const result = buildHomeCarouselItems({
      generators: [g],
      sessionsByGenerator: new Map(),
      assignmentsByGenerator: new Map(),
      nextMaintenanceByGenerator: new Map(),
      users: USERS,
      admin: false,
      userId: 'user-1',
      now: NOW
    })
    expect(result[0].nextMaintenance).toBeNull()
  })

  it('empty sessions produce lifetimeHours=0 and status=available', () => {
    const g = makeGenerator()
    const result = buildHomeCarouselItems({
      generators: [g],
      sessionsByGenerator: new Map(),
      assignmentsByGenerator: new Map(),
      nextMaintenanceByGenerator: new Map(),
      users: USERS,
      admin: false,
      userId: 'user-1',
      now: NOW
    })
    expect(result[0].lifetimeHours).toBe(0)
    expect(result[0].statusInfo.status).toBe('available')
    expect(result[0].statusInfo.openSession).toBeNull()
    expect(result[0].statusInfo.consecutiveRunHours).toBe(0)
  })

  it.each([
    { who: 'admin', admin: true, assignee: 'user-2', expected: true },
    {
      who: 'assigned member',
      admin: false,
      assignee: 'user-1',
      expected: true
    },
    { who: 'other member', admin: false, assignee: 'user-2', expected: false }
  ])('canOperate is $expected for $who', ({ admin, assignee, expected }) => {
    const g = makeGenerator()
    const [item] = buildHomeCarouselItems({
      generators: [g],
      sessionsByGenerator: new Map(),
      assignmentsByGenerator: new Map([
        [g.id, [makeAssignment({ userId: assignee })]]
      ]),
      nextMaintenanceByGenerator: new Map(),
      users: USERS,
      userId: 'user-1',
      admin,
      now: NOW
    })
    expect(item.canOperate).toBe(expected)
  })
})
