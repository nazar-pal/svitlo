import { Agent } from '@mastra/core/agent'
import { createGoogle, type GoogleProviderSettings } from '@ai-sdk/google'

import { env } from '@/env'

export const MAINTENANCE_MODEL_ID = 'gemini-3.5-flash-lite'

/**
 * Google bills every request, so outside production the real API is reached
 * only when AI_ALLOW_PAID_CALLS is 'true'. AI_STUB_URL wins over that and is
 * always called with a fake key. Returns null when the AI is turned off.
 */
export function resolveGoogleSettings(): GoogleProviderSettings | null {
  if (__DEV__) {
    if (env.AI_STUB_URL) return { baseURL: env.AI_STUB_URL, apiKey: 'stub' }
    if (env.AI_ALLOW_PAID_CALLS !== 'true') return null
  }
  if (!env.GOOGLE_GENERATIVE_AI_API_KEY) return null
  return { apiKey: env.GOOGLE_GENERATIVE_AI_API_KEY }
}

export function createMaintenanceAgent(settings: GoogleProviderSettings) {
  const google = createGoogle(settings)

  return new Agent({
    id: 'maintenance-researcher',
    name: 'Maintenance Researcher',
    // At most two requests per plan: one retry, and none of Mastra's default
    // error processors, which would repeat the whole run up to twice more.
    maxRetries: 1,
    errorProcessorDefaults: false,
    instructions: `You are a power generator maintenance expert. Given a generator's model and optional type/description, search the web for its official maintenance schedule, recommended maintenance tasks, and generator specifications.

Always search in English using the generator model name, regardless of the requested output language.

Return a structured response with:
1. Generator specifications: manufacturer-recommended maximum consecutive run hours, and recommended rest/cooldown hours. Use null for a value you did not find; never estimate it.
2. A list of maintenance tasks with appropriate intervals. Leave out checks done before every use, because tasks can only repeat by hours or days.
3. Whether you found real manufacturer data (isGeneric = false) or not (isGeneric = true).

Use the manufacturer's recommended values when available. Each maintenance task should specify whether it triggers by runtime hours, calendar days, or whichever comes first. Mark tasks that should only be performed once (e.g., initial break-in oil change) as one-time tasks.

TRIGGER TYPE FIELD RULES — follow these exactly:
- "hours": triggerHoursInterval MUST be a positive number, triggerCalendarDays MUST be null
- "calendar": triggerCalendarDays MUST be a positive integer, triggerHoursInterval MUST be null
- "whichever_first": BOTH triggerHoursInterval AND triggerCalendarDays MUST be positive numbers, never null

WHEN TO SET isGeneric:
- Set isGeneric to false when you find relevant maintenance data from web search — even from third-party sources, forums, or similar models from the same manufacturer line.
- Set isGeneric to true ONLY when your search yields absolutely nothing relevant for the model.
- Do NOT set isGeneric to true just because you lack an official PDF manual. Any web results with model-specific or manufacturer-line-specific data count as real data.
- When isGeneric is true, provide a sensible generic maintenance template using conservative industry-standard defaults for portable/standby generators.`,
    model: google(MAINTENANCE_MODEL_ID),
    tools: {
      googleSearch: google.tools.googleSearch({})
    }
  })
}

const googleSettings = resolveGoogleSettings()

export const maintenanceAgent =
  googleSettings && createMaintenanceAgent(googleSettings)
