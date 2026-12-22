import { z } from 'zod'

import { unavailablePlan } from '@/data/server/ai/generic-plan'
import { maintenanceAgent } from '@/data/server/ai/maintenance-agent'
import { consumeRateLimit } from '@/data/server/rate-limit'
import {
  maintenanceSuggestionSchema,
  rawTaskSchema,
  sanitizeSources,
  type SuggestionTask
} from '@/data/shared/maintenance-suggestion'

import { protectedProcedure } from '../orpc'

const rawSuggestionSchema = z.object({
  maxConsecutiveRunHours: z.number().nullable(),
  requiredRestHours: z.number().nullable(),
  tasks: z.array(rawTaskSchema),
  sources: z.array(z.string()),
  modelInfo: z.string(),
  isGeneric: z.boolean()
})

const DAY_MS = 24 * 60 * 60 * 1000
const DAILY_PLANS_PER_USER = 10
const DAILY_PLANS_TOTAL = 300

const MAX_MODEL_LENGTH = 200
const MAX_DESCRIPTION_LENGTH = 1000
const MAX_OUTPUT_TOKENS = 16_384

// Shorter than the client's own 45s timeout, so the client gets an answer
// instead of giving up on a request that is still being paid for.
const GENERATE_TIMEOUT_MS = 40_000

export const DEFAULT_CALENDAR_DAYS = 90
export const ASSUMED_DAILY_HOURS = 8
const MAX_HOURS = 100_000
const MAX_CALENDAR_DAYS = 3650

function usableHours(value: number | null): number | null {
  return value !== null && value > 0 ? Math.min(value, MAX_HOURS) : null
}

function usableDays(value: number | null): number | null {
  if (value === null || value <= 0) return null
  return Math.min(Math.max(Math.round(value), 1), MAX_CALENDAR_DAYS)
}

/**
 * Turns whatever intervals the AI returned into ones the app can save: only the
 * fields the trigger type uses are set, and they are always positive.
 */
export function repairTasks(
  tasks: z.infer<typeof rawTaskSchema>[]
): SuggestionTask[] {
  return tasks
    .filter(task => task.taskName.trim())
    .map(task => {
      const hours = usableHours(task.triggerHoursInterval)
      const days = usableDays(task.triggerCalendarDays)
      const byCalendar = {
        ...task,
        triggerType: 'calendar' as const,
        triggerHoursInterval: null,
        triggerCalendarDays: days ?? DEFAULT_CALENDAR_DAYS
      }

      switch (task.triggerType) {
        case 'hours':
          if (hours === null) return byCalendar
          return {
            ...task,
            triggerHoursInterval: hours,
            triggerCalendarDays: null
          }

        case 'calendar':
          return byCalendar

        case 'whichever_first':
          if (hours !== null)
            return {
              ...task,
              triggerHoursInterval: hours,
              triggerCalendarDays:
                days ?? usableDays(Math.ceil(hours / ASSUMED_DAILY_HOURS))
            }
          if (days !== null)
            return {
              ...task,
              triggerHoursInterval: days * ASSUMED_DAILY_HOURS,
              triggerCalendarDays: days
            }
          return byCalendar

        default:
          throw new Error(
            `Unknown trigger type: ${task.triggerType satisfies never}`
          )
      }
    })
}

const UKRAINIAN_OUTPUT = [
  'OUTPUT LANGUAGE: Ukrainian (uk)',
  '- taskName: write in Ukrainian',
  '- description: write in Ukrainian',
  '- modelInfo: write in Ukrainian',
  '- triggerType: ALWAYS use exact English values ("hours", "calendar", "whichever_first")',
  '- sources: keep original URLs',
  '- All numeric fields and booleans: keep as-is'
].join('\n')

// Long text is cut rather than rejected: released apps do not limit these
// fields and would only show a raw validation error.
const suggestionInputSchema = z.object({
  generatorModel: z
    .string()
    .trim()
    .min(1)
    .transform(text => text.slice(0, MAX_MODEL_LENGTH)),
  description: z
    .string()
    .trim()
    .transform(text => text.slice(0, MAX_DESCRIPTION_LENGTH))
    .optional(),
  locale: z.enum(['en', 'uk']).default('en')
})

// Not the user id: deleting the account and signing in again gives a new one,
// which would start the count over.
async function hashEmail(email: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(email.toLowerCase())
  )
  return Array.from(new Uint8Array(digest), byte =>
    byte.toString(16).padStart(2, '0')
  ).join('')
}

export const aiRouter = {
  suggestMaintenancePlan: protectedProcedure
    .errors({
      TOO_MANY_REQUESTS: {
        message: 'Daily AI limit reached. Please try again tomorrow.'
      }
    })
    .input(suggestionInputSchema)
    .output(maintenanceSuggestionSchema)
    .handler(async ({ input, context, errors, signal }) => {
      if (!maintenanceAgent) return unavailablePlan(input.locale)

      const isWithinUserLimit = await consumeRateLimit(context.db, {
        key: `ai-plan:user:${await hashEmail(context.session.user.email)}`,
        limit: DAILY_PLANS_PER_USER,
        windowMs: DAY_MS
      })
      if (!isWithinUserLimit) throw errors.TOO_MANY_REQUESTS()

      const isWithinTotalLimit = await consumeRateLimit(context.db, {
        key: 'ai-plan:total',
        limit: DAILY_PLANS_TOTAL,
        windowMs: DAY_MS
      })
      if (!isWithinTotalLimit) {
        console.error('[suggestMaintenancePlan] daily total limit reached')
        return unavailablePlan(input.locale)
      }

      const prompt = [
        `Generator: ${input.generatorModel}`,
        input.description ? `Description: ${input.description}` : null,
        input.locale === 'uk' ? UKRAINIAN_OUTPUT : null
      ]
        .filter(Boolean)
        .join('\n')

      const timeout = AbortSignal.timeout(GENERATE_TIMEOUT_MS)

      try {
        const result = await maintenanceAgent.generate(prompt, {
          structuredOutput: { schema: rawSuggestionSchema },
          modelSettings: { maxOutputTokens: MAX_OUTPUT_TOKENS },
          abortSignal: signal ? AbortSignal.any([signal, timeout]) : timeout
        })
        const raw = rawSuggestionSchema.parse(result.object)

        return maintenanceSuggestionSchema.parse({
          ...raw,
          maxConsecutiveRunHours: usableHours(raw.maxConsecutiveRunHours),
          requiredRestHours: usableHours(raw.requiredRestHours),
          tasks: repairTasks(raw.tasks),
          sources: sanitizeSources(raw.sources)
        })
      } catch (error) {
        console.error(
          '[suggestMaintenancePlan] AI generation failed:',
          error instanceof Error ? error.message : error
        )
        return unavailablePlan(input.locale)
      }
    })
}
