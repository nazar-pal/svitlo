import { compareDesc, parseISO } from 'date-fns'
import type { TFunction } from 'i18next'

import type { GeneratorSession } from '@/data/client/db-schema'
import type {
  MaintenanceRecord,
  MaintenanceTemplate
} from '@/data/client/db-schema/maintenance'
import {
  mergeRunIntervals,
  type RunInterval,
  totalRunHours
} from '@/lib/generator/run-intervals'
import { formatHours, hoursBetween } from '@/lib/utils/time'
import { usesCalendar, usesHours } from './trigger-type'

export type MaintenanceUrgency = 'overdue' | 'due_soon' | 'ok'

export const MAINTENANCE_URGENCY_META = {
  overdue: {
    color: 'danger',
    textClass: 'text-danger',
    bgClass: 'bg-danger-soft'
  },
  due_soon: {
    color: 'warning',
    textClass: 'text-warning',
    bgClass: 'bg-warning-soft'
  },
  ok: { color: 'muted', textClass: 'text-muted', bgClass: 'bg-default' }
} as const satisfies Record<
  MaintenanceUrgency,
  { color: string; textClass: string; bgClass: string }
>

// ── Shared remaining-time calculation ──────────────────────────────────────

interface RemainingTime {
  hoursRemaining: number | null
  daysRemaining: number | null
}

function computeRemaining(
  template: MaintenanceTemplate,
  lastPerformedAt: string | null,
  runs: readonly RunInterval[],
  now: Date
): RemainingTime {
  let hoursRemaining: number | null = null
  let daysRemaining: number | null = null

  if (usesHours(template.triggerType)) {
    const interval = template.triggerHoursInterval!
    // Like the calendar half, a recurring task counts from its creation until
    // the first record, so a new task on a used generator is not overdue at
    // once. The price: runs logged later for dates before that do not count.
    // "Once at 500h" means the generator's lifetime hours, so it has no start.
    const since =
      lastPerformedAt ?? (template.isOneTime ? null : template.createdAt)
    hoursRemaining =
      interval -
      totalRunHours(runs, since ? parseISO(since).getTime() : undefined)
  }

  if (usesCalendar(template.triggerType)) {
    const intervalDays = template.triggerCalendarDays!
    const referenceDate = lastPerformedAt ?? template.createdAt
    daysRemaining =
      intervalDays - hoursBetween(referenceDate, now.toISOString()) / 24
  }

  return { hoursRemaining, daysRemaining }
}

function urgencyFromRemaining(
  { hoursRemaining, daysRemaining }: RemainingTime,
  template: MaintenanceTemplate
): MaintenanceUrgency {
  if (
    (hoursRemaining !== null && hoursRemaining <= 0) ||
    (daysRemaining !== null && daysRemaining <= 0)
  )
    return 'overdue'

  if (
    (hoursRemaining !== null &&
      template.triggerHoursInterval != null &&
      hoursRemaining <= template.triggerHoursInterval * 0.2) ||
    (daysRemaining !== null &&
      template.triggerCalendarDays != null &&
      daysRemaining <= template.triggerCalendarDays * 0.2)
  )
    return 'due_soon'

  return 'ok'
}

function lastRecordForTemplate(
  records: readonly MaintenanceRecord[],
  templateId: string
): MaintenanceRecord | undefined {
  return records
    .filter(r => r.templateId === templateId)
    .sort((a, b) =>
      compareDesc(parseISO(a.performedAt), parseISO(b.performedAt))
    )[0]
}

// ── Public API ─────────────────────────────────────────────────────────────

export interface NextMaintenanceCardInfo {
  templateId: string
  taskName: string
  urgency: MaintenanceUrgency
  hoursRemaining: number | null
  daysRemaining: number | null
}

/**
 * Find the most urgent maintenance item for a generator. Returns null if
 * nothing can come due: no templates, or only completed one-time tasks.
 */
export function computeNextMaintenance(
  templates: readonly MaintenanceTemplate[],
  records: readonly MaintenanceRecord[],
  sessions: readonly GeneratorSession[],
  now: Date
): NextMaintenanceCardInfo | null {
  const next = computeAllMaintenanceItems(
    templates,
    records,
    sessions,
    now
  ).find(item => item.hoursRemaining !== null || item.daysRemaining !== null)
  if (!next) return null
  const { generatorId: _, ...info } = next
  return info
}

export interface MaintenanceItemInfo extends NextMaintenanceCardInfo {
  generatorId: string
}

/**
 * Compute due status for ALL maintenance templates, sorted by urgency.
 * Unlike `computeNextMaintenance` which returns only the most urgent item,
 * this returns every template's status.
 */
export function computeAllMaintenanceItems(
  templates: readonly MaintenanceTemplate[],
  records: readonly MaintenanceRecord[],
  sessions: readonly GeneratorSession[],
  now: Date
): MaintenanceItemInfo[] {
  if (templates.length === 0) return []

  const runs = mergeRunIntervals(sessions, now)

  const items: (MaintenanceItemInfo & { sortValue: number })[] = templates.map(
    template => {
      const lastRecord = lastRecordForTemplate(records, template.id)
      const lastPerformedAt = lastRecord?.performedAt ?? null

      if (template.isOneTime && lastRecord)
        return {
          templateId: template.id,
          generatorId: template.generatorId,
          taskName: template.taskName,
          urgency: 'ok' as const,
          sortValue: Infinity,
          hoursRemaining: null,
          daysRemaining: null
        }

      const { hoursRemaining, daysRemaining } = computeRemaining(
        template,
        lastPerformedAt,
        runs,
        now
      )

      const urgency = urgencyFromRemaining(
        { hoursRemaining, daysRemaining },
        template
      )

      let sortValue: number
      if (hoursRemaining !== null && daysRemaining !== null)
        sortValue = Math.min(hoursRemaining, daysRemaining * 24)
      else if (hoursRemaining !== null) sortValue = hoursRemaining
      else sortValue = (daysRemaining ?? Infinity) * 24

      return {
        templateId: template.id,
        generatorId: template.generatorId,
        taskName: template.taskName,
        urgency,
        sortValue,
        hoursRemaining,
        daysRemaining
      }
    }
  )

  const urgencyRank = { overdue: 0, due_soon: 1, ok: 2 } as const
  items.sort((a, b) => {
    const tierDiff = urgencyRank[a.urgency] - urgencyRank[b.urgency]
    if (tierDiff !== 0) return tierDiff
    return a.sortValue - b.sortValue
  })

  return items.map(({ sortValue: _, ...rest }) => rest)
}

export function formatMaintenanceLabel(
  info: Pick<NextMaintenanceCardInfo, 'hoursRemaining' | 'daysRemaining'>,
  t: TFunction
): string {
  const { hoursRemaining, daysRemaining } = info
  const isOverdue =
    (hoursRemaining !== null && hoursRemaining < 0) ||
    (daysRemaining !== null && daysRemaining < 0)

  if (isOverdue) {
    const overdueHours = hoursRemaining !== null ? -hoursRemaining : null
    const overdueDays = daysRemaining !== null ? -daysRemaining : null
    if (overdueHours !== null && overdueDays !== null)
      return overdueHours >= overdueDays * 24
        ? t('due.overdueHours', { hours: formatHours(overdueHours, t) })
        : t('due.overdueDays', { days: String(Math.ceil(overdueDays)) })
    if (overdueHours !== null)
      return t('due.overdueHours', { hours: formatHours(overdueHours, t) })
    if (overdueDays !== null)
      return t('due.overdueDays', { days: String(Math.ceil(overdueDays)) })
    return t('due.overdue')
  }

  if (hoursRemaining !== null && daysRemaining !== null)
    return hoursRemaining <= daysRemaining * 24
      ? t('due.inHours', { hours: formatHours(hoursRemaining, t) })
      : formatDaysRemaining(daysRemaining, t)
  if (hoursRemaining !== null)
    return t('due.inHours', { hours: formatHours(hoursRemaining, t) })
  if (daysRemaining !== null) return formatDaysRemaining(daysRemaining, t)
  return ''
}

function formatDaysRemaining(days: number, t: TFunction): string {
  return days < 1
    ? t('due.inHours', { hours: formatHours(days * 24, t) })
    : t('due.inDays', { days: String(Math.round(days)) })
}

/**
 * Render a maintenance template's recurrence schedule (e.g. "Every 100h",
 * "Once at 30 days") from its one-time flag and trigger type.
 */
export function formatScheduleLabel(
  template: Pick<
    MaintenanceTemplate,
    'isOneTime' | 'triggerType' | 'triggerHoursInterval' | 'triggerCalendarDays'
  >,
  t: TFunction
): string {
  const hours = template.triggerHoursInterval ?? 0
  const days = t('time.days', { count: template.triggerCalendarDays ?? 0 })
  const oneTime = !!template.isOneTime

  switch (template.triggerType) {
    case 'hours':
      return oneTime
        ? t('maintenanceTemplate.onceAtHours', { hours })
        : t('maintenanceTemplate.everyHours', { hours })
    case 'calendar':
      return oneTime
        ? t('maintenanceTemplate.onceAtDays', { days })
        : t('maintenanceTemplate.everyDays', { days })
    case 'whichever_first':
      return oneTime
        ? t('maintenanceTemplate.onceAtBoth', { hours, days })
        : t('maintenanceTemplate.everyBoth', { hours, days })
    default:
      throw new Error(
        `unhandled trigger type: ${template.triggerType satisfies never}`
      )
  }
}
