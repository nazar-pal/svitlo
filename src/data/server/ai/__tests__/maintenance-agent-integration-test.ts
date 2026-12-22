import { z } from 'zod'

import { env } from '@/env'

import {
  createMaintenanceAgent,
  resolveGoogleSettings
} from '../maintenance-agent'

jest.mock('@/env', () => {
  // Read while maintenance-agent loads, before the test bodies run.
  Object.assign(globalThis, { __DEV__: true })
  return { env: {} }
})

const schema = z.object({
  taskName: z.string(),
  triggerHoursInterval: z.number().nullable()
})
const answer = { taskName: 'Oil change', triggerHoursInterval: 100 }

function geminiResponse(plan: unknown) {
  return Response.json({
    candidates: [
      {
        index: 0,
        content: { role: 'model', parts: [{ text: JSON.stringify(plan) }] },
        finishReason: 'STOP'
      }
    ],
    usageMetadata: {
      promptTokenCount: 1,
      candidatesTokenCount: 1,
      totalTokenCount: 2
    }
  })
}

const originalFetch = globalThis.fetch
const outsideFetch = jest.fn()

beforeEach(() => {
  outsideFetch.mockReset().mockRejectedValue(new Error('no network in tests'))
  globalThis.fetch = outsideFetch
})
afterEach(() => {
  globalThis.fetch = originalFetch
})

describe('createMaintenanceAgent', () => {
  it('asks one Gemini model, with Google Search and the response schema', async () => {
    const providerFetch = jest.fn(async (..._args: Parameters<typeof fetch>) =>
      geminiResponse(answer)
    )
    const agent = createMaintenanceAgent({
      apiKey: 'fake',
      fetch: providerFetch
    })

    const result = await agent.generate('Generator: Honda EU2200i', {
      structuredOutput: { schema }
    })

    expect(result.object).toEqual(answer)
    expect(providerFetch).toHaveBeenCalledTimes(1)
    const [url, init] = providerFetch.mock.calls[0]
    expect(String(url)).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent'
    )
    const body = JSON.parse(String(init?.body))
    expect(body.tools).toEqual([{ googleSearch: {} }])
    expect(body.generationConfig).toMatchObject({
      responseMimeType: 'application/json',
      responseJsonSchema: {
        type: 'object',
        required: ['taskName', 'triggerHoursInterval']
      }
    })
    expect(body.contents[0].parts[0].text).toBe('Generator: Honda EU2200i')
    // Telemetry and model lookups would go through the global fetch.
    expect(outsideFetch).not.toHaveBeenCalled()
  })

  it('sends at most two requests when Google keeps failing', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation()
    const providerFetch = jest.fn(async () =>
      Response.json(
        { error: { code: 503, message: 'busy', status: 'UNAVAILABLE' } },
        { status: 503 }
      )
    )
    const agent = createMaintenanceAgent({
      apiKey: 'fake',
      fetch: providerFetch
    })

    await expect(
      agent.generate('Generator: X', { structuredOutput: { schema } })
    ).rejects.toThrow('busy')

    expect(providerFetch).toHaveBeenCalledTimes(2)
    consoleError.mockRestore()
  })
})

describe('resolveGoogleSettings', () => {
  function resolve(
    isDev: boolean,
    values: {
      GOOGLE_GENERATIVE_AI_API_KEY?: string
      AI_STUB_URL?: string
      AI_ALLOW_PAID_CALLS?: 'true' | 'false'
    }
  ) {
    Object.assign(globalThis, { __DEV__: isDev })
    Object.assign(env, {
      GOOGLE_GENERATIVE_AI_API_KEY: undefined,
      AI_STUB_URL: undefined,
      AI_ALLOW_PAID_CALLS: undefined,
      ...values
    })
    return resolveGoogleSettings()
  }
  const key = { GOOGLE_GENERATIVE_AI_API_KEY: 'real-key' }
  const stub = { AI_STUB_URL: 'http://localhost:8790' }

  it('never uses the real key in development by default', () => {
    expect(resolve(true, key)).toBeNull()
    expect(resolve(true, { ...key, AI_ALLOW_PAID_CALLS: 'false' })).toBeNull()
  })

  it('uses the real key in development only when paid calls are allowed', () => {
    expect(resolve(true, { ...key, AI_ALLOW_PAID_CALLS: 'true' })).toEqual({
      apiKey: 'real-key'
    })
  })

  it('sends a fake key to the stub, even when paid calls are allowed', () => {
    expect(
      resolve(true, { ...key, ...stub, AI_ALLOW_PAID_CALLS: 'true' })
    ).toEqual({ apiKey: 'stub', baseURL: 'http://localhost:8790' })
  })

  it('ignores the development variables in production', () => {
    expect(resolve(false, { ...key, ...stub })).toEqual({ apiKey: 'real-key' })
  })

  it('is off without a key', () => {
    expect(resolve(false, {})).toBeNull()
  })
})
