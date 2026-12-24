import type { MaintenanceSuggestion } from '@/data/shared/maintenance-suggestion'

export interface SuggestionRequest {
  generatorModel: string
  description?: string
  locale: 'en' | 'uk'
}

export type SuggestionPlan = MaintenanceSuggestion

export interface AlertPromptCopy {
  title: string
  message: string
  confirmLabel: string
  cancelLabel: string
}

export interface AlertErrorCopy {
  title: string
  message: string
}

export type FailureReason =
  'signed-out' | 'limit-reached' | 'timeout' | 'unavailable'

export interface OrchestratorCopy {
  offline: AlertErrorCopy
  consentPrompt: AlertPromptCopy
  errorTitle: string
  failureMessages: Record<FailureReason, string>
  genericPrompt: AlertPromptCopy
  unavailablePrompt: AlertPromptCopy
}

export interface AIPort {
  checkConnectivity(): Promise<boolean>
  hasConsent(): boolean
  rememberConsent(): void
  requestPlan(
    req: SuggestionRequest,
    signal: AbortSignal
  ): Promise<SuggestionPlan>
  alertPrompt(copy: AlertPromptCopy): Promise<boolean>
  alertError(copy: AlertErrorCopy): Promise<void>
  sleep(ms: number, signal: AbortSignal): Promise<void>
}

export type SuggestionResult =
  | { kind: 'offline' }
  | { kind: 'cancelled' }
  | { kind: 'consent-declined' }
  | { kind: 'failed'; reason: FailureReason }
  | { kind: 'rejected-generic'; plan: SuggestionPlan }
  | { kind: 'accepted'; plan: SuggestionPlan }
