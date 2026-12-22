import { ORPCError } from '@orpc/client'

import { requestSuggestion } from '../request-suggestion'
import type {
  AIPort,
  AlertPromptCopy,
  OrchestratorCopy,
  SuggestionPlan,
  SuggestionRequest
} from '../ai-port'

const copy: OrchestratorCopy = {
  offline: { title: 'Offline', message: 'No internet' },
  consentPrompt: {
    title: 'Consent',
    message: 'Send to Google?',
    confirmLabel: 'Allow',
    cancelLabel: 'Deny'
  },
  errorTitle: 'Error',
  failureMessages: {
    'signed-out': 'Sign in again',
    'limit-reached': 'Limit reached',
    timeout: 'Timed out',
    unavailable: 'Generic error'
  },
  genericPrompt: {
    title: 'Generic',
    message: 'Use generic?',
    confirmLabel: 'Yes',
    cancelLabel: 'No'
  },
  unavailablePrompt: {
    title: 'Unavailable',
    message: 'AI is down. Use generic?',
    confirmLabel: 'Yes',
    cancelLabel: 'No'
  }
}

const request: SuggestionRequest = { generatorModel: 'X', locale: 'en' }

function makePlan(overrides: Partial<SuggestionPlan> = {}): SuggestionPlan {
  return {
    maxConsecutiveRunHours: 8,
    requiredRestHours: 4,
    tasks: [],
    sources: [],
    modelInfo: '',
    isGeneric: false,
    ...overrides
  }
}

interface FakePort {
  port: AIPort
  setConnectivity(v: boolean): void
  setConsent(v: boolean): void
  hasConsent(): boolean
  resolvePlan(p: SuggestionPlan): void
  rejectPlan(e: unknown): void
  resolvePrompt(v: boolean): void
  waitForPrompt(): Promise<void>
  alertErrorCalls: { title: string; message: string }[]
  prompts: AlertPromptCopy[]
  requestPlanCallCount(): number
  waitForPlanRequest(): Promise<void>
}

function makeFakePort(): FakePort {
  let connectivity = true
  const alertErrorCalls: { title: string; message: string }[] = []
  const prompts: AlertPromptCopy[] = []
  let consent = true
  let pendingPlan: {
    resolve: (p: SuggestionPlan) => void
    reject: (e: unknown) => void
  } | null = null
  let pendingPrompt: ((b: boolean) => void) | null = null
  let promptCalledNotifier: (() => void) | null = null
  let requestPlanCount = 0
  let planRequestedNotifier: (() => void) | null = null

  const port: AIPort = {
    async checkConnectivity() {
      return connectivity
    },
    hasConsent: () => consent,
    rememberConsent() {
      consent = true
    },
    requestPlan(_req, signal) {
      requestPlanCount++
      return new Promise<SuggestionPlan>((resolve, reject) => {
        pendingPlan = { resolve, reject }
        planRequestedNotifier?.()
        if (signal.aborted) {
          reject(new Error('Aborted'))
          return
        }
        signal.addEventListener('abort', () => reject(new Error('Aborted')))
      })
    },
    async alertPrompt(c) {
      prompts.push(c)
      return new Promise<boolean>(resolve => {
        pendingPrompt = resolve
        promptCalledNotifier?.()
      })
    },
    async alertError(c) {
      alertErrorCalls.push(c)
    },
    sleep(ms, signal) {
      return new Promise<void>((resolve, reject) => {
        const id = setTimeout(resolve, ms)
        signal.addEventListener('abort', () => {
          clearTimeout(id)
          reject(new Error('Aborted'))
        })
      })
    }
  }

  return {
    port,
    setConnectivity(v) {
      connectivity = v
    },
    setConsent(v) {
      consent = v
    },
    hasConsent: () => consent,
    resolvePlan(p) {
      pendingPlan?.resolve(p)
    },
    rejectPlan(e) {
      pendingPlan?.reject(e)
    },
    resolvePrompt(v) {
      pendingPrompt?.(v)
    },
    waitForPrompt() {
      if (pendingPrompt) return Promise.resolve()
      return new Promise<void>(resolve => {
        promptCalledNotifier = resolve
      })
    },
    alertErrorCalls,
    prompts,
    requestPlanCallCount() {
      return requestPlanCount
    },
    waitForPlanRequest() {
      if (pendingPlan) return Promise.resolve()
      return new Promise<void>(resolve => {
        planRequestedNotifier = resolve
      })
    }
  }
}

describe('requestSuggestion', () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })
  afterEach(() => {
    jest.useRealTimers()
  })

  it('returns offline when connectivity check fails', async () => {
    const fake = makeFakePort()
    fake.setConnectivity(false)
    const ctrl = new AbortController()

    const result = await requestSuggestion({
      request,
      port: fake.port,
      copy,
      signal: ctrl.signal
    })

    expect(result).toEqual({ kind: 'offline' })
    expect(fake.requestPlanCallCount()).toBe(0)
    expect(fake.alertErrorCalls).toEqual([copy.offline])
  })

  it('returns cancelled when signal is pre-aborted', async () => {
    const fake = makeFakePort()
    const ctrl = new AbortController()
    ctrl.abort()

    const result = await requestSuggestion({
      request,
      port: fake.port,
      copy,
      signal: ctrl.signal
    })

    expect(result).toEqual({ kind: 'cancelled' })
    expect(fake.requestPlanCallCount()).toBe(0)
    expect(fake.alertErrorCalls).toHaveLength(0)
  })

  it('returns cancelled when aborted during in-flight request', async () => {
    const fake = makeFakePort()
    const ctrl = new AbortController()

    const promise = requestSuggestion({
      request,
      port: fake.port,
      copy,
      signal: ctrl.signal
    })

    await Promise.resolve()
    await Promise.resolve()
    ctrl.abort()

    const result = await promise
    expect(result).toEqual({ kind: 'cancelled' })
    expect(fake.alertErrorCalls).toHaveLength(0)
  })

  it('returns failed with timeout message when sleep fires first', async () => {
    const fake = makeFakePort()
    const ctrl = new AbortController()

    const promise = requestSuggestion({
      request,
      port: fake.port,
      copy,
      signal: ctrl.signal,
      timeoutMs: 45_000
    })

    await Promise.resolve()
    await Promise.resolve()
    jest.advanceTimersByTime(45_000)

    const result = await promise
    expect(result).toEqual({ kind: 'failed', reason: 'timeout' })
    expect(fake.alertErrorCalls).toEqual([
      { title: 'Error', message: 'Timed out' }
    ])
  })

  it.each([
    [new ORPCError('UNAUTHORIZED'), 'signed-out', 'Sign in again'],
    [new ORPCError('TOO_MANY_REQUESTS'), 'limit-reached', 'Limit reached'],
    [
      new ORPCError('INTERNAL_SERVER_ERROR', { message: 'raw server text' }),
      'unavailable',
      'Generic error'
    ],
    [new TypeError('Network request failed'), 'unavailable', 'Generic error']
  ])(
    'explains %s in translated copy, never the raw message',
    async (error, reason, message) => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
      const fake = makeFakePort()

      const promise = requestSuggestion({
        request,
        port: fake.port,
        copy,
        signal: new AbortController().signal
      })
      await Promise.resolve()
      await Promise.resolve()
      fake.rejectPlan(error)

      expect(await promise).toEqual({ kind: 'failed', reason })
      expect(fake.alertErrorCalls).toEqual([{ title: 'Error', message }])
      warn.mockRestore()
    }
  )

  describe('consent', () => {
    async function requestWithoutConsent() {
      const fake = makeFakePort()
      fake.setConsent(false)
      const promise = requestSuggestion({
        request,
        port: fake.port,
        copy,
        signal: new AbortController().signal
      })
      await fake.waitForPrompt()
      expect(fake.prompts).toEqual([copy.consentPrompt])
      expect(fake.requestPlanCallCount()).toBe(0)
      return { fake, promise }
    }

    it('sends nothing when the user declines', async () => {
      const { fake, promise } = await requestWithoutConsent()
      fake.resolvePrompt(false)

      expect(await promise).toEqual({ kind: 'consent-declined' })
      expect(fake.requestPlanCallCount()).toBe(0)
      expect(fake.hasConsent()).toBe(false)
    })

    it('remembers the consent and sends the request', async () => {
      const { fake, promise } = await requestWithoutConsent()
      fake.resolvePrompt(true)
      await fake.waitForPlanRequest()
      const plan = makePlan()
      fake.resolvePlan(plan)

      expect(await promise).toEqual({ kind: 'accepted', plan })
      expect(fake.hasConsent()).toBe(true)
    })
  })

  it.each([
    [true, 'accepted'],
    [false, 'failed']
  ])(
    'says the AI is unavailable, not that no data was found (template: %s)',
    async (useTemplate, kind) => {
      const fake = makeFakePort()
      const promise = requestSuggestion({
        request,
        port: fake.port,
        copy,
        signal: new AbortController().signal
      })
      await Promise.resolve()
      await Promise.resolve()
      fake.resolvePlan(makePlan({ isGeneric: true, unavailable: true }))
      await fake.waitForPrompt()
      fake.resolvePrompt(useTemplate)

      expect((await promise).kind).toBe(kind)
      expect(fake.prompts).toEqual([copy.unavailablePrompt])
    }
  )

  it('returns accepted for non-generic plan without prompting', async () => {
    const fake = makeFakePort()
    const ctrl = new AbortController()
    const plan = makePlan({ isGeneric: false })

    const promise = requestSuggestion({
      request,
      port: fake.port,
      copy,
      signal: ctrl.signal
    })

    await Promise.resolve()
    await Promise.resolve()
    fake.resolvePlan(plan)

    const result = await promise
    expect(result).toEqual({ kind: 'accepted', plan })
    expect(fake.prompts).toEqual([])
  })

  it('returns accepted when generic plan is confirmed', async () => {
    const fake = makeFakePort()
    const ctrl = new AbortController()
    const plan = makePlan({ isGeneric: true })

    const promise = requestSuggestion({
      request,
      port: fake.port,
      copy,
      signal: ctrl.signal
    })

    await Promise.resolve()
    await Promise.resolve()
    fake.resolvePlan(plan)
    await fake.waitForPrompt()
    fake.resolvePrompt(true)

    const result = await promise
    expect(result).toEqual({ kind: 'accepted', plan })
    expect(fake.prompts).toEqual([copy.genericPrompt])
  })

  it('returns rejected-generic when generic plan is declined', async () => {
    const fake = makeFakePort()
    const ctrl = new AbortController()
    const plan = makePlan({ isGeneric: true })

    const promise = requestSuggestion({
      request,
      port: fake.port,
      copy,
      signal: ctrl.signal
    })

    await Promise.resolve()
    await Promise.resolve()
    fake.resolvePlan(plan)
    await fake.waitForPrompt()
    fake.resolvePrompt(false)

    const result = await promise
    expect(result).toEqual({ kind: 'rejected-generic', plan })
  })

  it('success wins race against timeout, no alert', async () => {
    const fake = makeFakePort()
    const ctrl = new AbortController()
    const plan = makePlan({ isGeneric: false })

    const promise = requestSuggestion({
      request,
      port: fake.port,
      copy,
      signal: ctrl.signal,
      timeoutMs: 45_000
    })

    await Promise.resolve()
    await Promise.resolve()
    jest.advanceTimersByTime(44_000)
    fake.resolvePlan(plan)

    const result = await promise
    expect(result).toEqual({ kind: 'accepted', plan })
    expect(fake.alertErrorCalls).toHaveLength(0)
  })

  it('returns cancelled if signal aborts after plan, before prompt response', async () => {
    const fake = makeFakePort()
    const ctrl = new AbortController()
    const plan = makePlan({ isGeneric: true })

    const promise = requestSuggestion({
      request,
      port: fake.port,
      copy,
      signal: ctrl.signal
    })

    await Promise.resolve()
    await Promise.resolve()
    fake.resolvePlan(plan)
    await fake.waitForPrompt()
    ctrl.abort()
    fake.resolvePrompt(false)

    const result = await promise
    expect(result).toEqual({ kind: 'cancelled' })
  })
})
