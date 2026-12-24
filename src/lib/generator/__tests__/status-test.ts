import type { GeneratorSession } from '@/data/client/db-schema'
import { computeGeneratorStatus, computeLifetimeHours } from '../status'

// Long after every session below, so no rest period is still running.
const NOW = new Date('2026-02-01T00:00:00Z')

function session(start: string, stop: string | null): GeneratorSession {
  return {
    id: `session-${start}`,
    generatorId: 'gen-1',
    startedByUserId: 'user-1',
    stoppedByUserId: stop ? 'user-1' : null,
    startedAt: start,
    stoppedAt: stop
  }
}

function gen(maxRun: number, rest: number) {
  return { maxConsecutiveRunHours: maxRun, requiredRestHours: rest }
}

describe('computeGeneratorStatus', () => {
  it('returns available with no sessions', () => {
    const result = computeGeneratorStatus(gen(8, 4), [], NOW)
    expect(result.status).toBe('available')
    expect(result.openSession).toBeNull()
    expect(result.restEndsAt).toBeNull()
    expect(result.consecutiveRunHours).toBe(0)
  })

  it('returns running with a single open session', () => {
    const sessions = [session('2026-01-15T10:00:00Z', null)]
    const result = computeGeneratorStatus(gen(8, 4), sessions, NOW)
    expect(result.status).toBe('running')
    expect(result.openSession).toBe(sessions[0])
    expect(result.consecutiveRunHours).toBe(0)
  })

  it('accumulates hours from prior closed sessions within rest window', () => {
    const sessions = [
      // Open session started right after the closed one ended
      session('2026-01-15T13:00:00Z', null),
      // Closed session: 3 hours
      session('2026-01-15T10:00:00Z', '2026-01-15T13:00:00Z')
    ]
    const result = computeGeneratorStatus(gen(8, 4), sessions, NOW)
    expect(result.status).toBe('running')
    expect(result.consecutiveRunHours).toBe(3)
  })

  it('does not accumulate hours past a gap exceeding requiredRestHours', () => {
    const sessions = [
      // Open session
      session('2026-01-15T20:00:00Z', null),
      // Closed session with 5h gap before open (exceeds 4h rest)
      session('2026-01-15T12:00:00Z', '2026-01-15T15:00:00Z'),
      // Even earlier session
      session('2026-01-15T08:00:00Z', '2026-01-15T12:00:00Z')
    ]
    const result = computeGeneratorStatus(gen(8, 4), sessions, NOW)
    expect(result.status).toBe('running')
    // The 5h gap between 15:00 and 20:00 exceeds requiredRestHours (4)
    // so only the open session's prior block counts — none qualify
    expect(result.consecutiveRunHours).toBe(0)
  })

  it('returns available when closed sessions are below maxConsecutiveRunHours', () => {
    const sessions = [
      session('2026-01-15T10:00:00Z', '2026-01-15T12:00:00Z') // 2 hours
    ]
    const result = computeGeneratorStatus(gen(8, 4), sessions, NOW)
    expect(result.status).toBe('available')
    expect(result.consecutiveRunHours).toBe(2)
  })

  it('returns resting when hours >= max and rest period is in the future', () => {
    // Set "now" to 2 hours after the last session stopped
    const now = new Date('2026-01-15T14:00:00Z')

    const sessions = [
      // 4h session
      session('2026-01-15T08:00:00Z', '2026-01-15T12:00:00Z'),
      // 5h session just before (gap < rest)
      session('2026-01-15T03:00:00Z', '2026-01-15T08:00:00Z')
    ]
    // Total: 9h >= 8h max, last stopped at 12:00, rest ends at 12:00 + 4h = 16:00
    // Current time is 14:00 which is before 16:00 → still resting
    const result = computeGeneratorStatus(gen(8, 4), sessions, now)
    expect(result.status).toBe('resting')
    expect(result.restEndsAt).toEqual(new Date('2026-01-15T16:00:00Z'))
    expect(result.consecutiveRunHours).toBe(9)
  })

  it('returns available when rest period has expired', () => {
    // Set "now" to well after the rest period would have ended
    const now = new Date('2026-01-16T00:00:00Z')

    const sessions = [
      session('2026-01-15T08:00:00Z', '2026-01-15T12:00:00Z'),
      session('2026-01-15T03:00:00Z', '2026-01-15T08:00:00Z')
    ]
    // Total: 9h >= 8h max, rest ends at 16:00, now is midnight → rest expired
    const result = computeGeneratorStatus(gen(8, 4), sessions, now)
    expect(result.status).toBe('available')
  })

  it('treats exactly maxConsecutiveRunHours as resting', () => {
    const now = new Date('2026-01-15T14:00:00Z')

    const sessions = [
      // Exactly 8 hours
      session('2026-01-15T04:00:00Z', '2026-01-15T12:00:00Z')
    ]
    const result = computeGeneratorStatus(gen(8, 4), sessions, now)
    expect(result.status).toBe('resting')
  })

  it('stops accumulating at a gap exceeding requiredRestHours (closed only)', () => {
    const now = new Date('2026-01-15T23:00:00Z')

    const sessions = [
      // Recent block: 3h
      session('2026-01-15T18:00:00Z', '2026-01-15T21:00:00Z'),
      // 5h gap (exceeds 4h rest) — this session should NOT count
      session('2026-01-15T10:00:00Z', '2026-01-15T13:00:00Z')
    ]
    const result = computeGeneratorStatus(gen(8, 4), sessions, now)
    // Only 3h accumulated, below 8h max → available
    expect(result.status).toBe('available')
    expect(result.consecutiveRunHours).toBe(3)
  })

  it('accumulates across multiple consecutive sessions with small gaps', () => {
    const now = new Date('2026-01-15T16:00:00Z')

    const sessions = [
      // Session 3: 2h (14:00-14:00... let me make it right)
      session('2026-01-15T12:00:00Z', '2026-01-15T14:00:00Z'), // 2h
      // 1h gap (< 4h rest)
      session('2026-01-15T08:00:00Z', '2026-01-15T11:00:00Z'), // 3h
      // 1h gap (< 4h rest)
      session('2026-01-15T04:00:00Z', '2026-01-15T07:00:00Z') // 3h
    ]
    // Total: 2 + 3 + 3 = 8h >= 8h max
    // Rest ends at 14:00 + 4h = 18:00, now is 16:00 → resting
    const result = computeGeneratorStatus(gen(8, 4), sessions, now)
    expect(result.status).toBe('resting')
    expect(result.consecutiveRunHours).toBe(8)
  })

  it('has no rest end once the rest is over', () => {
    const sessions = [session('2026-01-15T04:00:00Z', '2026-01-15T12:00:00Z')]
    const after = new Date('2026-01-15T16:00:00Z')
    expect(computeGeneratorStatus(gen(8, 4), sessions, after)).toMatchObject({
      status: 'available',
      restEndsAt: null
    })
  })

  it('starts a new block after a pause of exactly the required rest', () => {
    const sessions = [
      session('2026-01-15T04:00:00Z', '2026-01-15T12:00:00Z'), // 8h
      session('2026-01-15T16:00:00Z', null)
    ]
    const now = new Date('2026-01-15T17:00:00Z')
    expect(
      computeGeneratorStatus(gen(8, 4), sessions, now).consecutiveRunHours
    ).toBe(0)
  })
})

describe('computeGeneratorStatus with overlapping sessions', () => {
  it('counts a run logged by two members once', () => {
    const run = session('2026-01-15T08:00:00Z', '2026-01-15T12:30:00Z')
    const result = computeGeneratorStatus(
      gen(8, 4),
      [run, { ...run, id: 'duplicate' }],
      new Date('2026-01-15T13:00:00Z')
    )
    expect(result.status).toBe('available')
    expect(result.consecutiveRunHours).toBe(4.5)
  })

  it('keeps the consecutive block across a run nested in a longer one', () => {
    const sessions = [
      session('2026-01-15T10:00:00Z', '2026-01-15T19:00:00Z'), // 9h
      session('2026-01-15T20:00:00Z', '2026-01-16T12:30:00Z'), // 16.5h
      session('2026-01-16T01:00:00Z', '2026-01-16T02:00:00Z') // inside it
    ]
    const result = computeGeneratorStatus(
      gen(8, 4),
      sessions,
      new Date('2026-01-16T13:00:00Z')
    )
    expect(result.status).toBe('resting')
    expect(result.consecutiveRunHours).toBe(25.5)
  })

  it('counts only the part of a finished run from before the open one', () => {
    const sessions = [
      session('2026-01-15T12:00:00Z', null),
      session('2026-01-15T10:00:00Z', '2026-01-15T13:00:00Z'), // 2h before it
      session('2026-01-15T13:10:00Z', '2026-01-15T13:40:00Z') // fully inside
    ]
    const result = computeGeneratorStatus(
      gen(8, 4),
      sessions,
      new Date('2026-01-15T14:00:00Z')
    )
    expect(result.status).toBe('running')
    expect(result.consecutiveRunHours).toBe(2)
  })

  it('treats the earliest of two open sessions as the running one', () => {
    const later = session('2026-01-15T11:00:00Z', null)
    const earlier = session('2026-01-15T10:00:00Z', null)
    const result = computeGeneratorStatus(gen(8, 4), [later, earlier], NOW)
    expect(result.openSession).toBe(earlier)
  })
})

it('becomes available at the exact moment the rest period ends', () => {
  const sessions = [session('2026-01-15T04:00:00Z', '2026-01-15T12:00:00Z')]
  const statusAt = (now: string) =>
    computeGeneratorStatus(gen(8, 4), sessions, new Date(now)).status

  expect(statusAt('2026-01-15T15:59:59Z')).toBe('resting')
  expect(statusAt('2026-01-15T16:00:00Z')).toBe('available')
})

describe('computeLifetimeHours', () => {
  it('returns 0 for empty sessions', () => {
    expect(computeLifetimeHours([], NOW)).toBe(0)
  })

  it('returns correct hours for a closed session', () => {
    const sessions = [session('2026-01-15T10:00:00Z', '2026-01-15T13:00:00Z')]
    expect(computeLifetimeHours(sessions, NOW)).toBe(3)
  })

  it('sums hours across multiple closed sessions', () => {
    const sessions = [
      session('2026-01-15T10:00:00Z', '2026-01-15T12:00:00Z'), // 2h
      session('2026-01-15T14:00:00Z', '2026-01-15T17:00:00Z') // 3h
    ]
    expect(computeLifetimeHours(sessions, NOW)).toBe(5)
  })

  it('includes elapsed time for open sessions', () => {
    const now = new Date('2026-01-15T12:00:00Z')

    const sessions = [
      session('2026-01-15T10:00:00Z', null) // open, 2h elapsed
    ]
    expect(computeLifetimeHours(sessions, now)).toBe(2)
  })

  it('counts overlapping sessions once, including an open one', () => {
    const sessions = [
      session('2026-01-15T10:00:00Z', '2026-01-15T13:00:00Z'),
      session('2026-01-15T12:00:00Z', '2026-01-15T14:00:00Z'),
      session('2026-01-15T13:30:00Z', null)
    ]
    const now = new Date('2026-01-15T15:00:00Z')
    expect(computeLifetimeHours(sessions, now)).toBe(5)
  })

  it('is never negative when the clock sample predates the open session', () => {
    const sessions = [session('2026-01-15T10:00:30Z', null)]
    const now = new Date('2026-01-15T10:00:00Z')
    expect(computeLifetimeHours(sessions, now)).toBe(0)
  })

  it('ignores a finished run that ends before it starts', () => {
    const sessions = [
      session('2026-01-15T10:00:00Z', '2026-01-15T12:00:00Z'),
      session('2026-01-20T10:00:00Z', '2026-01-19T10:00:00Z')
    ]
    expect(computeLifetimeHours(sessions, NOW)).toBe(2)
    expect(
      computeGeneratorStatus(gen(8, 4), sessions, NOW).consecutiveRunHours
    ).toBe(2)
  })
})
