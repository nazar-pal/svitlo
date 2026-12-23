// Runs the real procedure, agent and rate limiter against an in-process
// Postgres. Only the network is fake, and it answers a single host.
import { call, type InferRouterInitialContext } from '@orpc/server'

import { rateLimits } from '@/data/server/db-schema'

import {
  closeServerDatabase,
  createTestServerDatabase,
  resetServerDatabase
} from '../powersync/__tests__/test-server-db'

const STUB_URL = 'http://ai-stub.test'

jest.mock('@/env', () => {
  // Read when maintenance-agent loads.
  Object.assign(globalThis, { __DEV__: true })
  return { env: { AI_STUB_URL: 'http://ai-stub.test' } }
})
jest.mock('@/data/server', () => ({ db: {} }))
jest.mock('@/data/server/auth', () => ({ auth: {} }))

import { aiRouter } from '../ai'

let db: Awaited<ReturnType<typeof createTestServerDatabase>>['db']

const answer = {
  maxConsecutiveRunHours: 10,
  requiredRestHours: 0,
  tasks: [
    {
      taskName: 'Oil change',
      description: 'Change oil',
      triggerType: 'hours',
      triggerHoursInterval: 100,
      triggerCalendarDays: 0,
      isOneTime: false
    }
  ],
  sources: ['https://honda.com/manual', 'https://honda.com@evil.example/'],
  modelInfo: 'Honda EU2200i',
  isGeneric: false
}

const originalFetch = globalThis.fetch
const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>()

beforeAll(async () => {
  ;({ db } = await createTestServerDatabase())
})
beforeEach(async () => {
  await resetServerDatabase()
  jest.spyOn(console, 'error').mockImplementation(() => {})
  fetchMock.mockReset().mockImplementation(async () =>
    Response.json({
      candidates: [
        {
          index: 0,
          content: { role: 'model', parts: [{ text: JSON.stringify(answer) }] },
          finishReason: 'STOP'
        }
      ]
    })
  )
  globalThis.fetch = fetchMock
})
afterEach(() => {
  globalThis.fetch = originalFetch
  jest.restoreAllMocks()
})
afterAll(closeServerDatabase)

function suggest(
  input: { generatorModel: string; description?: string; locale?: 'en' | 'uk' },
  {
    userId = 'user-1',
    email = `${userId}@test.com`,
    signal
  }: { userId?: string; email?: string; signal?: AbortSignal } = {}
) {
  const context = {
    db,
    headers: new Headers(),
    session: { user: { id: userId, email } }
  } as unknown as InferRouterInitialContext<typeof aiRouter>
  return call(aiRouter.suggestMaintenancePlan, input, { context, signal })
}

function sentBody() {
  return JSON.parse(String(fetchMock.mock.calls[0][1]?.body))
}

describe('suggestMaintenancePlan', () => {
  it('returns a plan the app can save, contacting only the AI host', async () => {
    const plan = await suggest({ generatorModel: 'Honda EU2200i' })

    expect(plan).toEqual({
      ...answer,
      requiredRestHours: null,
      tasks: [{ ...answer.tasks[0], triggerCalendarDays: null }],
      sources: ['https://honda.com/manual']
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      `${STUB_URL}/models/gemini-3.5-flash-lite:generateContent`
    )
  })

  it('caps the length of the text and of the answer', async () => {
    await suggest({
      generatorModel: 'M'.repeat(5000),
      description: 'D'.repeat(50_000)
    })

    expect(sentBody().contents[0].parts[0].text).toBe(
      `Generator: ${'M'.repeat(200)}\nDescription: ${'D'.repeat(1000)}`
    )
    expect(sentBody().generationConfig.maxOutputTokens).toBe(16_384)
  })

  it('tells the AI what each field of the answer means', async () => {
    await suggest({ generatorModel: 'X' })

    const described = expect.objectContaining({
      description: expect.any(String)
    })
    expect(sentBody().generationConfig.responseJsonSchema.properties).toEqual({
      maxConsecutiveRunHours: described,
      requiredRestHours: described,
      tasks: expect.objectContaining({ type: 'array' }),
      sources: described,
      modelInfo: described,
      isGeneric: described
    })
  })

  it('rejects a blank model without calling the AI', async () => {
    await expect(suggest({ generatorModel: '   ' })).rejects.toMatchObject({
      code: 'BAD_REQUEST'
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('allows a user 10 plans a day, without affecting other users', async () => {
    for (let i = 0; i < 10; i++) await suggest({ generatorModel: 'X' })

    await expect(suggest({ generatorModel: 'X' })).rejects.toMatchObject({
      code: 'TOO_MANY_REQUESTS'
    })
    expect(fetchMock).toHaveBeenCalledTimes(10)

    const other = await suggest({ generatorModel: 'X' }, { userId: 'user-2' })
    expect(other.unavailable).toBeUndefined()
  })

  it('keeps the count when someone deletes the account and signs up again', async () => {
    const email = 'same@test.com'
    for (let i = 0; i < 10; i++)
      await suggest({ generatorModel: 'X' }, { email })

    await expect(
      suggest({ generatorModel: 'X' }, { userId: 'user-2', email })
    ).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' })
  })

  it('stops calling the AI after 300 plans a day for everyone', async () => {
    await db.insert(rateLimits).values({
      key: 'ai-plan:total',
      count: 300,
      windowStartedAt: new Date()
    })

    const plan = await suggest({ generatorModel: 'X' })

    expect(plan.unavailable).toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('stops the AI request when the app cancels', async () => {
    let aiSignal: AbortSignal | null | undefined
    const app = new AbortController()
    fetchMock.mockImplementation((_url, init) => {
      aiSignal = init?.signal
      app.abort()
      return new Promise((_, reject) =>
        aiSignal?.addEventListener('abort', () => reject(aiSignal?.reason))
      )
    })

    await suggest({ generatorModel: 'X' }, { signal: app.signal })

    expect(aiSignal?.aborted).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('gives up on a slow AI after 40 seconds, before the app does', async () => {
    const deadline = new AbortController()
    const timeout = jest
      .spyOn(AbortSignal, 'timeout')
      .mockReturnValue(deadline.signal)
    fetchMock.mockImplementation((_url, init) => {
      const aiSignal = init?.signal
      return new Promise((_, reject) => {
        aiSignal?.addEventListener('abort', () => reject(aiSignal.reason))
        deadline.abort()
      })
    })

    const plan = await suggest({ generatorModel: 'X' })

    expect(plan.unavailable).toBe(true)
    expect(timeout).toHaveBeenCalledWith(40_000)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
