import { z } from 'zod'

import {
  TRIGGER_TYPES,
  usesCalendar,
  usesHours
} from '@/lib/maintenance/trigger-type'

export const rawTaskSchema = z.object({
  taskName: z.string().describe('Name of the maintenance task'),
  description: z.string().describe('What this task involves'),
  triggerType: z
    .enum(TRIGGER_TYPES)
    .describe(
      'When this task triggers. "hours" = by runtime hours, "calendar" = by calendar days, "whichever_first" = whichever threshold is reached first'
    ),
  triggerHoursInterval: z
    .number()
    .nullable()
    .describe(
      'Runtime hours between maintenance. Required for "hours" and "whichever_first", must be null for "calendar"'
    ),
  // Not `.int()`: one fractional day would throw away the whole AI answer.
  triggerCalendarDays: z
    .number()
    .nullable()
    .describe(
      'Calendar days between maintenance. Required for "calendar" and "whichever_first", must be null for "hours"'
    ),
  isOneTime: z
    .boolean()
    .describe('True for tasks performed only once (e.g. break-in oil change)')
})

const taskSchema = rawTaskSchema
  .extend({
    triggerHoursInterval: z.number().positive().nullable(),
    triggerCalendarDays: z.number().int().positive().nullable()
  })
  .superRefine((task, ctx) => {
    if (usesHours(task.triggerType) && task.triggerHoursInterval == null)
      ctx.addIssue({
        code: 'custom',
        path: ['triggerHoursInterval'],
        message: 'Required for this trigger type'
      })

    if (usesCalendar(task.triggerType) && task.triggerCalendarDays == null)
      ctx.addIssue({
        code: 'custom',
        path: ['triggerCalendarDays'],
        message: 'Required for this trigger type'
      })
  })

export const maintenanceSuggestionSchema = z.object({
  maxConsecutiveRunHours: z
    .number()
    .nullable()
    .describe(
      'Manufacturer-recommended max consecutive runtime hours, null if not found'
    ),
  requiredRestHours: z
    .number()
    .nullable()
    .describe(
      'Recommended cooldown/rest hours after max runtime, null if not found'
    ),
  tasks: z.array(taskSchema),
  sources: z
    .array(z.string())
    .describe('URLs of the pages the plan is based on'),
  modelInfo: z
    .string()
    .describe(
      'One or two short sentences: the generator model and where the data comes from'
    ),
  isGeneric: z
    .boolean()
    .describe(
      'True only if the search found nothing relevant for the model, so the plan uses generic industry defaults'
    ),
  unavailable: z
    .boolean()
    .optional()
    .describe(
      'True if the AI could not answer, so the plan says nothing about the model'
    )
})

export type SuggestionTask = z.infer<typeof taskSchema>
export type MaintenanceSuggestion = z.infer<typeof maintenanceSuggestionSchema>

const MAX_SOURCES = 5

/**
 * Sources are text written by the model, so keep only links whose host is what
 * it looks like: https, and no `https://honda.com@evil.example` credentials.
 */
export function sanitizeSources(sources: string[]): string[] {
  const links = sources
    .filter(source => URL.canParse(source))
    .map(source => new URL(source))
    .filter(url => url.protocol === 'https:' && !url.username && !url.password)
    .map(url => url.href)
  return [...new Set(links)].slice(0, MAX_SOURCES)
}
