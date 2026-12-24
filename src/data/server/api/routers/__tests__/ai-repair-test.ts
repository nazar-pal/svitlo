jest.mock('../../orpc', () => ({
  protectedProcedure: {
    errors: () => ({
      input: () => ({ output: () => ({ handler: () => ({}) }) })
    })
  }
}))

jest.mock('@/data/server/ai/maintenance-agent', () => ({}))
jest.mock('@/data/server/rate-limit', () => ({}))

import { unavailablePlan } from '@/data/server/ai/generic-plan'
import { insertMaintenanceTemplateSchema } from '@/data/shared/validation'

import { repairTasks, DEFAULT_CALENDAR_DAYS, ASSUMED_DAILY_HOURS } from '../ai'

function task(
  triggerType: 'hours' | 'calendar' | 'whichever_first',
  hours: number | null,
  days: number | null
) {
  return {
    taskName: 'Test task',
    description: 'A test task',
    triggerType,
    triggerHoursInterval: hours,
    triggerCalendarDays: days,
    isOneTime: false
  }
}

describe('repairTasks', () => {
  describe('hours trigger type', () => {
    it('returns unchanged when triggerHoursInterval is present', () => {
      const input = [task('hours', 100, null)]
      const result = repairTasks(input)
      expect(result[0].triggerType).toBe('hours')
      expect(result[0].triggerHoursInterval).toBe(100)
    })

    it('converts to calendar when triggerHoursInterval is missing', () => {
      const input = [task('hours', null, null)]
      const result = repairTasks(input)
      expect(result[0].triggerType).toBe('calendar')
      expect(result[0].triggerCalendarDays).toBe(DEFAULT_CALENDAR_DAYS)
      expect(result[0].triggerHoursInterval).toBeNull()
    })
  })

  describe('calendar trigger type', () => {
    it('returns unchanged when triggerCalendarDays is present', () => {
      const input = [task('calendar', null, 180)]
      const result = repairTasks(input)
      expect(result[0].triggerType).toBe('calendar')
      expect(result[0].triggerCalendarDays).toBe(180)
    })

    it('adds default days when triggerCalendarDays is missing', () => {
      const input = [task('calendar', null, null)]
      const result = repairTasks(input)
      expect(result[0].triggerType).toBe('calendar')
      expect(result[0].triggerCalendarDays).toBe(DEFAULT_CALENDAR_DAYS)
    })
  })

  describe('whichever_first trigger type', () => {
    it('returns unchanged when both fields present', () => {
      const input = [task('whichever_first', 100, 180)]
      const result = repairTasks(input)
      expect(result[0].triggerType).toBe('whichever_first')
      expect(result[0].triggerHoursInterval).toBe(100)
      expect(result[0].triggerCalendarDays).toBe(180)
    })

    it('computes days from hours when only hours provided', () => {
      const input = [task('whichever_first', 100, null)]
      const result = repairTasks(input)
      expect(result[0].triggerType).toBe('whichever_first')
      expect(result[0].triggerHoursInterval).toBe(100)
      expect(result[0].triggerCalendarDays).toBe(
        Math.ceil(100 / ASSUMED_DAILY_HOURS)
      )
    })

    it('computes hours from days when only days provided', () => {
      const input = [task('whichever_first', null, 30)]
      const result = repairTasks(input)
      expect(result[0].triggerType).toBe('whichever_first')
      expect(result[0].triggerCalendarDays).toBe(30)
      expect(result[0].triggerHoursInterval).toBe(30 * ASSUMED_DAILY_HOURS)
    })

    it('converts to calendar when neither field provided', () => {
      const input = [task('whichever_first', null, null)]
      const result = repairTasks(input)
      expect(result[0].triggerType).toBe('calendar')
      expect(result[0].triggerCalendarDays).toBe(DEFAULT_CALENDAR_DAYS)
      expect(result[0].triggerHoursInterval).toBeNull()
    })
  })

  it('repairs multiple tasks in a single call', () => {
    const input = [
      task('hours', 100, null),
      task('calendar', null, null),
      task('whichever_first', 200, null)
    ]
    const result = repairTasks(input)
    expect(result).toHaveLength(3)
    expect(result[0].triggerHoursInterval).toBe(100)
    expect(result[1].triggerCalendarDays).toBe(DEFAULT_CALENDAR_DAYS)
    expect(result[2].triggerCalendarDays).toBe(
      Math.ceil(200 / ASSUMED_DAILY_HOURS)
    )
  })
})

describe('repairTasks — values the app cannot save', () => {
  it.each([
    ['a zero in the unused field', task('hours', 100, 0)],
    ['a zero in the used field', task('hours', 0, null)],
    ['negative values', task('whichever_first', -5, -5)],
    ['a day value that rounds to zero', task('calendar', null, 0.2)]
  ])('makes %s valid', (_, input) => {
    const [repaired] = repairTasks([input])
    const result = insertMaintenanceTemplateSchema.safeParse({
      generatorId: 'g',
      ...repaired,
      triggerHoursInterval: repaired.triggerHoursInterval ?? undefined,
      triggerCalendarDays: repaired.triggerCalendarDays ?? undefined
    })
    expect(result.error).toBeUndefined()
  })

  it('caps huge intervals; that many days would not fit the Postgres integer column', () => {
    const [both, hoursOnly] = repairTasks([
      task('whichever_first', 1e12, 1e12),
      task('whichever_first', 1e12, null)
    ])
    const capped = { triggerHoursInterval: 100_000, triggerCalendarDays: 3650 }
    expect(both).toMatchObject(capped)
    expect(hoursOnly).toMatchObject(capped)
  })

  it('clears the field the trigger type does not use', () => {
    const [byHours, byDays] = repairTasks([
      task('hours', 100, 30),
      task('calendar', 100, 30)
    ])
    expect(byHours.triggerCalendarDays).toBeNull()
    expect(byDays.triggerHoursInterval).toBeNull()
  })

  it('falls back to the days it was given when hours are missing', () => {
    const [repaired] = repairTasks([task('hours', null, 30)])
    expect(repaired).toMatchObject({
      triggerType: 'calendar',
      triggerCalendarDays: 30
    })
  })

  it('drops tasks without a name', () => {
    expect(
      repairTasks([{ ...task('hours', 100, null), taskName: ' ' }])
    ).toEqual([])
  })
})

describe('unavailablePlan', () => {
  it('is marked as generic and unavailable, with no claims about the model', () => {
    expect(unavailablePlan('en')).toMatchObject({
      isGeneric: true,
      unavailable: true,
      sources: [],
      modelInfo: ''
    })
  })

  it('has the same schedule in every language', () => {
    const schedule = (locale: 'en' | 'uk') =>
      unavailablePlan(locale).tasks.map(t => [
        t.triggerType,
        t.triggerHoursInterval,
        t.triggerCalendarDays
      ])
    expect(schedule('uk')).toEqual(schedule('en'))
    expect(schedule('en')).toHaveLength(4)
  })

  it('uses the same Ukrainian word for oil as the task form', () => {
    expect(JSON.stringify(unavailablePlan('uk'))).not.toMatch(/масл/i)
  })
})
