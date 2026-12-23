import { useEffect, useReducer, useRef, useState } from 'react'

import type { EditableItem } from '@/components/suggestion-card'
import type {
  AIPort,
  FailureReason,
  OrchestratorCopy,
  SuggestionPlan
} from '@/data/client/ai/ai-port'
import { defaultAIPort } from '@/data/client/ai/ai-port-default'
import { requestSuggestion } from '@/data/client/ai/request-suggestion'
import type { AppLocale } from '@/lib/i18n'
import { useTranslation } from '@/lib/i18n'

import {
  EMPTY_ITEM,
  itemErrors,
  type MaintenanceInput,
  toEditableItem,
  toMaintenanceInput,
  willBeSaved
} from './editable-item'

export type AIFailure = 'offline' | FailureReason

export interface AIPlanInfo {
  /** The model the plan was made for; the form's model may change later. */
  model: string
  sources: string[]
  modelInfo: string
  isGeneric: boolean
  /** False when a limit was not found, so its field keeps the app's default. */
  hasAllLimits: boolean
}

type State =
  | { kind: 'choose'; lastFailure: AIFailure | null }
  | { kind: 'loading' }
  | { kind: 'editing'; items: EditableItem[]; ai: AIPlanInfo | null }

type Action =
  | { type: 'request_start' }
  | { type: 'request_failed'; reason: AIFailure }
  | { type: 'request_accepted'; model: string; plan: SuggestionPlan }
  | { type: 'enter_manual' }
  | { type: 'reset' }
  | { type: 'add_empty_item' }
  | { type: 'update_item'; index: number; update: Partial<EditableItem> }

interface Recommendations {
  maxConsecutiveRunHours: string | null
  requiredRestHours: string | null
}

interface UseAISuggestionsParams {
  userId: string
  locale: AppLocale
  port?: AIPort
}

const INITIAL_STATE: State = { kind: 'choose', lastFailure: null }

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'request_start':
      return { kind: 'loading' }
    case 'request_failed':
      return { kind: 'choose', lastFailure: action.reason }
    case 'request_accepted': {
      const { model, plan } = action
      return {
        kind: 'editing',
        items: plan.tasks.map(toEditableItem),
        ai: {
          model,
          sources: plan.sources,
          modelInfo: plan.modelInfo,
          isGeneric: plan.isGeneric,
          hasAllLimits:
            plan.maxConsecutiveRunHours !== null &&
            plan.requiredRestHours !== null
        }
      }
    }
    case 'enter_manual':
      return { kind: 'editing', items: [], ai: null }
    case 'reset':
      return INITIAL_STATE
    case 'add_empty_item':
      if (state.kind !== 'editing') return state
      return { ...state, items: [...state.items, EMPTY_ITEM] }
    case 'update_item': {
      if (state.kind !== 'editing') return state
      const items = state.items.map((item, i) =>
        i === action.index ? { ...item, ...action.update } : item
      )
      return { ...state, items }
    }
    default:
      throw new Error(
        `Unhandled AI action: ${JSON.stringify(action satisfies never)}`
      )
  }
}

export function useAISuggestions({
  userId,
  locale,
  port
}: UseAISuggestionsParams) {
  const { t } = useTranslation()
  const [state, dispatch] = useReducer(reducer, INITIAL_STATE)
  const [showItemErrors, setShowItemErrors] = useState(false)
  const controllerRef = useRef<AbortController | null>(null)

  // Without this, closing the sheet leaves the request running and its alerts
  // appear over whatever screen the user has moved on to.
  useEffect(() => () => controllerRef.current?.abort(), [])

  function buildCopy(): OrchestratorCopy {
    return {
      offline: {
        title: t('aiSuggestions.offline'),
        message: t('aiSuggestions.offlineDesc')
      },
      consentPrompt: {
        title: t('aiSuggestions.consentTitle'),
        message: t('aiSuggestions.consentDesc'),
        confirmLabel: t('aiSuggestions.consentAllow'),
        cancelLabel: t('aiSuggestions.consentDeny')
      },
      errorTitle: t('common.error'),
      failureMessages: {
        'signed-out': t('aiSuggestions.signedOut'),
        'limit-reached': t('aiSuggestions.limitReached'),
        timeout: t('aiSuggestions.timeout'),
        unavailable: t('aiSuggestions.failedToGet')
      },
      genericPrompt: {
        title: t('aiSuggestions.genericTitle'),
        message: t('aiSuggestions.genericPrompt'),
        confirmLabel: t('aiSuggestions.useTemplate'),
        cancelLabel: t('aiSuggestions.noThanks')
      },
      unavailablePrompt: {
        title: t('aiSuggestions.unavailableTitle'),
        message: t('aiSuggestions.unavailablePrompt'),
        confirmLabel: t('aiSuggestions.useTemplate'),
        cancelLabel: t('aiSuggestions.noThanks')
      }
    }
  }

  /** Resolves to the recommended limits, or null if no plan was accepted. */
  async function start({
    model,
    description
  }: {
    model: string
    description: string
  }): Promise<Recommendations | null> {
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller

    dispatch({ type: 'request_start' })

    const result = await requestSuggestion({
      request: {
        generatorModel: model,
        description: description || undefined,
        locale
      },
      port: port ?? defaultAIPort(userId),
      copy: buildCopy(),
      signal: controller.signal
    })

    if (controllerRef.current !== controller) return null

    switch (result.kind) {
      case 'cancelled':
        return null
      case 'offline':
        dispatch({ type: 'request_failed', reason: 'offline' })
        return null
      case 'failed':
        dispatch({ type: 'request_failed', reason: result.reason })
        return null
      case 'consent-declined':
      case 'rejected-generic':
        dispatch({ type: 'reset' })
        return null
      case 'accepted': {
        const { plan } = result
        dispatch({ type: 'request_accepted', model, plan })
        return {
          maxConsecutiveRunHours:
            plan.maxConsecutiveRunHours?.toString() ?? null,
          requiredRestHours: plan.requiredRestHours?.toString() ?? null
        }
      }
      default:
        throw new Error(`Unhandled SuggestionResult: ${result satisfies never}`)
    }
  }

  function startManual() {
    dispatch({ type: 'enter_manual' })
  }

  /** Cancels a running request, or clears the last failure or edited tasks. */
  function reset() {
    controllerRef.current?.abort()
    controllerRef.current = null
    setShowItemErrors(false)
    dispatch({ type: 'reset' })
  }

  function addEmptyItem() {
    dispatch({ type: 'add_empty_item' })
  }

  function updateItem(index: number, update: Partial<EditableItem>) {
    dispatch({ type: 'update_item', index, update })
  }

  /** Returns the tasks to save, or null after marking the invalid ones. */
  function validateTasks(): MaintenanceInput[] | null {
    if (state.kind !== 'editing') return null
    const isInvalid = state.items.some(
      item => Object.keys(itemErrors(item)).length > 0
    )
    setShowItemErrors(isInvalid)
    if (isInvalid) return null
    return state.items.filter(willBeSaved).map(toMaintenanceInput)
  }

  return {
    view: state,
    itemErrors:
      showItemErrors && state.kind === 'editing'
        ? state.items.map(itemErrors)
        : [],
    start,
    startManual,
    reset,
    addEmptyItem,
    updateItem,
    validateTasks
  }
}
