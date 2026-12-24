import { getFixedT } from 'i18next'

import { t } from '@/lib/i18n'

import { hoursBetween, formatDuration, formatHours } from '../time'

describe('hoursBetween', () => {
  it('returns 1.0 for dates exactly 1 hour apart', () => {
    expect(hoursBetween('2026-01-15T10:00:00Z', '2026-01-15T11:00:00Z')).toBe(1)
  })

  it('returns 0 for identical timestamps', () => {
    expect(hoursBetween('2026-01-15T10:00:00Z', '2026-01-15T10:00:00Z')).toBe(0)
  })

  it('returns fractional hours', () => {
    expect(hoursBetween('2026-01-15T10:00:00Z', '2026-01-15T10:30:00Z')).toBe(
      0.5
    )
  })

  it('returns negative value when start is after end', () => {
    expect(hoursBetween('2026-01-15T11:00:00Z', '2026-01-15T10:00:00Z')).toBe(
      -1
    )
  })
})

describe('formatDuration', () => {
  it('formats 0ms as "0:00:00"', () => {
    expect(formatDuration(0)).toBe('0:00:00')
  })

  it('formats exactly 1 hour', () => {
    expect(formatDuration(3_600_000)).toBe('1:00:00')
  })

  it('formats 1h 1m 1s correctly', () => {
    expect(formatDuration(3_661_000)).toBe('1:01:01')
  })

  it.each([
    [24, '24:00:00'],
    [26, '26:00:00'],
    [768, '768:00:00']
  ])('does not roll %i hours over into days', (hours, expected) => {
    expect(formatDuration(hours * 3_600_000)).toBe(expected)
  })

  it('clamps negative durations to zero', () => {
    expect(formatDuration(-300_000)).toBe('0:00:00')
  })

  it('pads minutes and seconds with leading zeros', () => {
    expect(formatDuration(60_000)).toBe('0:01:00')
    expect(formatDuration(1_000)).toBe('0:00:01')
  })
})

describe('formatHours', () => {
  it('formats sub-hour values as minutes', () => {
    expect(formatHours(0.5, t)).toBe('30m')
  })

  it('rounds sub-hour minutes', () => {
    expect(formatHours(0.99, t)).toBe('59m')
  })

  it('rolls over to the next unit instead of showing 60m', () => {
    expect(formatHours(0.995, t)).toBe('1h')
    expect(formatHours(9.96, t)).toBe('10h')
  })

  it('formats small hours with one decimal', () => {
    expect(formatHours(3.5, t)).toBe('3.5h')
  })

  it('drops the decimal from whole hours', () => {
    expect(formatHours(1.0, t)).toBe('1h')
  })

  it('rounds large hours to integer', () => {
    expect(formatHours(15.7, t)).toBe('16h')
  })

  it('formats exactly 10 hours as integer', () => {
    expect(formatHours(10, t)).toBe('10h')
  })

  it('uses the language of the given t', () => {
    const ukT = getFixedT('uk')
    expect(formatHours(10, ukT)).toBe('10\u00a0год')
    expect(formatHours(5.6, ukT)).toBe('5,6\u00a0год')
    expect(formatHours(0.5, ukT)).toBe('30\u00a0хв')
  })
})
