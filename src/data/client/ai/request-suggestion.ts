import { ORPCError } from '@orpc/client'

import type {
  AIPort,
  FailureReason,
  OrchestratorCopy,
  SuggestionPlan,
  SuggestionRequest,
  SuggestionResult
} from './ai-port'

const DEFAULT_TIMEOUT_MS = 45_000

export async function requestSuggestion(opts: {
  request: SuggestionRequest
  port: AIPort
  copy: OrchestratorCopy
  signal: AbortSignal
  timeoutMs?: number
}): Promise<SuggestionResult> {
  const { request, port, copy, signal } = opts
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS

  async function fail(reason: FailureReason): Promise<SuggestionResult> {
    await port.alertError({
      title: copy.errorTitle,
      message: copy.failureMessages[reason]
    })
    return { kind: 'failed', reason }
  }

  if (signal.aborted) return { kind: 'cancelled' }

  const online = await port.checkConnectivity()
  if (signal.aborted) return { kind: 'cancelled' }
  if (!online) {
    await port.alertError(copy.offline)
    return { kind: 'offline' }
  }

  if (!port.hasConsent()) {
    const agreed = await port.alertPrompt(copy.consentPrompt)
    if (signal.aborted) return { kind: 'cancelled' }
    if (!agreed) return { kind: 'consent-declined' }
    port.rememberConsent()
  }

  const child = new AbortController()
  const forwardAbort = () => child.abort()
  signal.addEventListener('abort', forwardAbort)

  let outcome: RaceOutcome
  try {
    outcome = await raceWithTimeout(port, request, child, timeoutMs)
  } catch (error) {
    if (signal.aborted) return { kind: 'cancelled' }
    console.warn('[ai] plan request failed', error)
    return fail(failureReasonOf(error))
  } finally {
    signal.removeEventListener('abort', forwardAbort)
  }

  if (signal.aborted) return { kind: 'cancelled' }
  if (outcome.kind === 'timeout') return fail('timeout')

  const { plan } = outcome
  if (!plan.unavailable && !plan.isGeneric) return { kind: 'accepted', plan }

  const confirmed = await port.alertPrompt(
    plan.unavailable ? copy.unavailablePrompt : copy.genericPrompt
  )
  if (signal.aborted) return { kind: 'cancelled' }
  if (confirmed) return { kind: 'accepted', plan }
  if (plan.unavailable) return { kind: 'failed', reason: 'unavailable' }
  return { kind: 'rejected-generic', plan }
}

function failureReasonOf(error: unknown): FailureReason {
  if (!(error instanceof ORPCError)) return 'unavailable'
  if (error.code === 'UNAUTHORIZED') return 'signed-out'
  if (error.code === 'TOO_MANY_REQUESTS') return 'limit-reached'
  return 'unavailable'
}

type RaceOutcome = { kind: 'plan'; plan: SuggestionPlan } | { kind: 'timeout' }

async function raceWithTimeout(
  port: AIPort,
  request: SuggestionRequest,
  child: AbortController,
  timeoutMs: number
): Promise<RaceOutcome> {
  const planPromise: Promise<RaceOutcome> = port
    .requestPlan(request, child.signal)
    .then(plan => ({ kind: 'plan', plan }))
  const timeoutPromise: Promise<RaceOutcome> = port
    .sleep(timeoutMs, child.signal)
    .then(() => ({ kind: 'timeout' }))

  // Prevent unhandled rejection from the loser once the race resolves.
  planPromise.catch(() => {})
  timeoutPromise.catch(() => {})

  const outcome = await Promise.race([planPromise, timeoutPromise])
  child.abort()
  return outcome
}
