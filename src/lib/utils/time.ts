import { differenceInMilliseconds, parseISO } from 'date-fns'
import type { TFunction } from 'i18next'

export function hoursBetween(start: string, end: string): number {
  return differenceInMilliseconds(parseISO(end), parseISO(start)) / 3_600_000
}

/** `h:mm:ss`. Hours keep counting past 24, they never roll over into days. */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function formatHours(hours: number, t: TFunction): string {
  const minutes = Math.round(hours * 60)
  if (minutes < 60) return `${minutes}${t('time.m')}`
  const tenths = Math.round(hours * 10) / 10
  if (tenths < 10) return `${tenths.toFixed(1)}${t('time.h')}`
  return `${Math.round(hours)}${t('time.h')}`
}
