import { act, renderHook, waitFor } from '@testing-library/react-native'

import type { EditableItem } from '@/components/suggestion-card'
import type {
  AIPort,
  SuggestionPlan,
  SuggestionResult
} from '@/data/client/ai/ai-port'
import * as requestSuggestionModule from '@/data/client/ai/request-suggestion'

import { useAISuggestions } from '../use-ai-suggestions'

jest.mock('@/lib/i18n', () => ({
  t: (key: string) => key,
  useTranslation: () => ({ t: (key: string) => key, locale: 'en' })
}))

jest.mock('@/data/client/ai/ai-port-default', () => ({
  defaultAIPort: () => {
    throw new Error('defaultAIPort should not be used in tests')
  }
}))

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

const noopPort: AIPort = {
  async checkConnectivity() {
    return true
  },
  hasConsent: () => true,
  rememberConsent() {},
  async requestPlan() {
    throw new Error('not used')
  },
  async alertPrompt() {
    return true
  },
  async alertError() {},
  async sleep() {}
}

describe('useAISuggestions', () => {
  let requestSpy: jest.SpyInstance

  beforeEach(() => {
    requestSpy = jest.spyOn(requestSuggestionModule, 'requestSuggestion')
  })

  afterEach(() => {
    requestSpy.mockRestore()
  })

  async function renderAI() {
    return await renderHook(() =>
      useAISuggestions({ userId: 'u', locale: 'en', port: noopPort })
    )
  }

  it('starts in choose view with no prior failure', async () => {
    const { result } = await renderAI()
    expect(result.current.view).toEqual({ kind: 'choose', lastFailure: null })
  })

  it('start → accepted exposes plan via editing view', async () => {
    const plan = makePlan({
      maxConsecutiveRunHours: 12,
      requiredRestHours: 6,
      sources: ['https://example.com'],
      modelInfo: 'Honda XYZ',
      isGeneric: true,
      tasks: [
        {
          taskName: 'Oil',
          description: 'Change',
          triggerType: 'hours',
          triggerHoursInterval: 50,
          triggerCalendarDays: null,
          isOneTime: false
        }
      ]
    })
    requestSpy.mockResolvedValue({ kind: 'accepted', plan } as SuggestionResult)
    const { result } = await renderAI()

    let started: unknown
    await act(async () => {
      started = await result.current.start({ model: 'M', description: '' })
    })

    expect(started).toEqual({
      maxConsecutiveRunHours: '12',
      requiredRestHours: '6'
    })

    const view = result.current.view
    if (view.kind !== 'editing') throw new Error('expected editing view')
    expect(view.ai).toEqual({
      model: 'M',
      sources: ['https://example.com'],
      modelInfo: 'Honda XYZ',
      isGeneric: true
    })
    expect(view.items).toHaveLength(1)
    expect(view.items[0]).toMatchObject({ taskName: 'Oil', selected: true })
  })

  it('start → accepted with null fields returns nullable recommendations', async () => {
    const plan = makePlan({
      maxConsecutiveRunHours: null,
      requiredRestHours: 6
    })
    requestSpy.mockResolvedValue({ kind: 'accepted', plan } as SuggestionResult)
    const { result } = await renderAI()

    let started: unknown
    await act(async () => {
      started = await result.current.start({ model: 'M', description: '' })
    })

    expect(started).toEqual({
      maxConsecutiveRunHours: null,
      requiredRestHours: '6'
    })
  })

  it('start → offline transitions to choose view with offline failure and null recommendations', async () => {
    requestSpy.mockResolvedValue({ kind: 'offline' } as SuggestionResult)
    const { result } = await renderAI()
    let started: unknown
    await act(async () => {
      started = await result.current.start({ model: 'M', description: '' })
    })
    expect(started).toBeNull()
    expect(result.current.view).toEqual({
      kind: 'choose',
      lastFailure: 'offline'
    })
  })

  it('start → failed transitions to choose view with the reason and null recommendations', async () => {
    requestSpy.mockResolvedValue({
      kind: 'failed',
      reason: 'limit-reached'
    } as SuggestionResult)
    const { result } = await renderAI()
    let started: unknown
    await act(async () => {
      started = await result.current.start({ model: 'M', description: '' })
    })
    expect(started).toBeNull()
    expect(result.current.view).toEqual({
      kind: 'choose',
      lastFailure: 'limit-reached'
    })
  })

  it('start → rejected-generic returns to choose view with no failure', async () => {
    requestSpy.mockResolvedValue({
      kind: 'rejected-generic',
      plan: makePlan({ isGeneric: true })
    } as SuggestionResult)
    const { result } = await renderAI()
    let started: unknown
    await act(async () => {
      started = await result.current.start({ model: 'M', description: '' })
    })
    expect(started).toBeNull()
    expect(result.current.view).toEqual({ kind: 'choose', lastFailure: null })
  })

  it('cancel mid-request: stale resolution does not flip view back to editing', async () => {
    let resolveResult: (r: SuggestionResult) => void = () => {}
    requestSpy.mockImplementation(
      () => new Promise<SuggestionResult>(r => (resolveResult = r))
    )
    const { result } = await renderAI()

    let pending: Promise<unknown> | null = null
    await act(() => {
      pending = result.current.start({ model: 'M', description: '' })
    })
    await waitFor(() => expect(result.current.view.kind).toBe('loading'))

    await act(() => {
      result.current.reset()
    })
    expect(result.current.view).toEqual({ kind: 'choose', lastFailure: null })

    await act(async () => {
      resolveResult({ kind: 'accepted', plan: makePlan() } as SuggestionResult)
      await pending
    })

    expect(result.current.view).toEqual({ kind: 'choose', lastFailure: null })
  })

  it('consent-declined returns to choose view with no failure', async () => {
    requestSpy.mockResolvedValue({
      kind: 'consent-declined'
    } as SuggestionResult)
    const { result } = await renderAI()
    await act(async () => {
      await result.current.start({ model: 'M', description: '' })
    })
    expect(result.current.view).toEqual({ kind: 'choose', lastFailure: null })
  })

  it('aborts the request when the screen closes', async () => {
    requestSpy.mockImplementation(() => new Promise(() => {}))
    const { result, unmount } = await renderAI()
    await act(() => {
      void result.current.start({ model: 'M', description: '' })
    })
    const { signal } = requestSpy.mock.calls[0][0]
    expect(signal.aborted).toBe(false)

    await unmount()

    expect(signal.aborted).toBe(true)
  })

  it('startManual → editing view with no AI metadata; addEmptyItem appends a blank task', async () => {
    const { result } = await renderAI()
    await act(() => result.current.startManual())
    let view = result.current.view
    if (view.kind !== 'editing') throw new Error('expected editing view')
    expect(view.ai).toBeNull()
    expect(view.items).toEqual([])

    await act(() => result.current.addEmptyItem())
    view = result.current.view
    if (view.kind !== 'editing') throw new Error('expected editing view')
    expect(view.items).toHaveLength(1)
    expect(view.items[0]).toMatchObject({ taskName: '', selected: true })
  })

  it('updateItem mutates only the targeted item', async () => {
    const plan = makePlan({
      tasks: [
        {
          taskName: 'A',
          description: '',
          triggerType: 'hours',
          triggerHoursInterval: 10,
          triggerCalendarDays: null,
          isOneTime: false
        },
        {
          taskName: 'B',
          description: '',
          triggerType: 'hours',
          triggerHoursInterval: 20,
          triggerCalendarDays: null,
          isOneTime: false
        }
      ]
    })
    requestSpy.mockResolvedValue({ kind: 'accepted', plan } as SuggestionResult)
    const { result } = await renderAI()

    await act(async () => {
      await result.current.start({ model: 'M', description: '' })
    })
    await act(() => {
      result.current.updateItem(1, { selected: false })
    })

    const view = result.current.view
    if (view.kind !== 'editing') throw new Error('expected editing view')
    expect(view.items[0].selected).toBe(true)
    expect(view.items[1].selected).toBe(false)
  })

  describe('validateTasks', () => {
    async function renderWithItems(...updates: Partial<EditableItem>[]) {
      const { result } = await renderAI()
      await act(() => result.current.startManual())
      for (const [index, update] of updates.entries()) {
        await act(() => result.current.addEmptyItem())
        await act(() => result.current.updateItem(index, update))
      }
      return result
    }

    async function validate(
      result: Awaited<ReturnType<typeof renderWithItems>>
    ) {
      let tasks: ReturnType<typeof result.current.validateTasks> = null
      await act(() => {
        tasks = result.current.validateTasks()
      })
      return tasks
    }

    it.each(['12.5', '12,5'])('reads %s as a decimal', async hoursText => {
      const result = await renderWithItems({ taskName: 'Oil', hoursText })

      expect(await validate(result)).toEqual([
        {
          taskName: 'Oil',
          description: undefined,
          triggerType: 'hours',
          triggerHoursInterval: 12.5,
          triggerCalendarDays: undefined,
          isOneTime: false
        }
      ])
    })

    it('leaves out the value of a field the trigger type hides', async () => {
      const result = await renderWithItems({
        taskName: 'Oil',
        hoursText: '100',
        daysText: '0'
      })

      expect(await validate(result)).toMatchObject([
        { triggerHoursInterval: 100, triggerCalendarDays: undefined }
      ])
      expect(result.current.itemErrors).toEqual([])
    })

    it('marks a task without a name instead of dropping it', async () => {
      const result = await renderWithItems({ hoursText: '100' })
      expect(result.current.itemErrors).toEqual([])

      expect(await validate(result)).toBeNull()
      expect(result.current.itemErrors).toEqual([
        { taskName: expect.any(String) }
      ])

      await act(() => result.current.updateItem(0, { taskName: 'Oil' }))
      expect(result.current.itemErrors).toEqual([{}])
      expect(await validate(result)).toHaveLength(1)
    })

    it.each(['', '1,5,5', '0'])('marks hours "%s"', async hoursText => {
      const result = await renderWithItems({ taskName: 'Oil', hoursText })

      expect(await validate(result)).toBeNull()
      expect(result.current.itemErrors).toEqual([
        { triggerHoursInterval: expect.any(String) }
      ])
    })

    it('skips untouched and unselected cards', async () => {
      const result = await renderWithItems(
        {},
        { hoursText: '100', selected: false }
      )
      expect(await validate(result)).toEqual([])
    })
  })

  it('every reachable reducer state maps to a known view kind', async () => {
    const { result } = await renderAI()

    expect(result.current.view.kind).toBe('choose')

    let resolve: (r: SuggestionResult) => void = () => {}
    requestSpy.mockImplementation(
      () => new Promise<SuggestionResult>(r => (resolve = r))
    )
    let pending: Promise<unknown> | null = null
    await act(() => {
      pending = result.current.start({ model: 'M', description: '' })
    })
    await waitFor(() => expect(result.current.view.kind).toBe('loading'))

    await act(async () => {
      resolve({ kind: 'offline' } as SuggestionResult)
      await pending
    })
    expect(result.current.view.kind).toBe('choose')

    requestSpy.mockResolvedValue({
      kind: 'failed',
      reason: 'timeout'
    } as SuggestionResult)
    await act(async () => {
      await result.current.start({ model: 'M', description: '' })
    })
    expect(result.current.view.kind).toBe('choose')

    requestSpy.mockResolvedValue({
      kind: 'accepted',
      plan: makePlan()
    } as SuggestionResult)
    await act(async () => {
      await result.current.start({ model: 'M', description: '' })
    })
    expect(result.current.view.kind).toBe('editing')

    await act(() => result.current.reset())
    expect(result.current.view.kind).toBe('choose')

    await act(() => result.current.startManual())
    expect(result.current.view.kind).toBe('editing')
  })
})
