import { once } from 'node:events'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import type { Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { z } from 'zod'

import { createMaintenanceAgent } from '@/data/server/ai/maintenance-agent'

import { createAiStubServer } from '../ai-stub-server'

jest.mock('@/env', () => {
  Object.assign(globalThis, { __DEV__: true })
  return { env: {} }
})

const schema = z.object({ modelInfo: z.string(), isGeneric: z.boolean() })

let server: Server

async function startStub(options: Parameters<typeof createAiStubServer>[0]) {
  server = createAiStubServer(options).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (address === null || typeof address === 'string')
    throw new Error('expected a TCP address')

  const agent = createMaintenanceAgent({
    apiKey: 'stub',
    baseURL: `http://127.0.0.1:${address.port}`
  })
  return async (model: string, abortSignal?: AbortSignal) => {
    const result = await agent.generate(`Generator: ${model}\nDescription: x`, {
      structuredOutput: { schema },
      abortSignal
    })
    return result.object
  }
}

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {})
  jest.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  server.closeAllConnections()
  server.close()
  jest.restoreAllMocks()
})

describe('fixtures', () => {
  it('picks the answer from the generator model', async () => {
    const ask = await startStub({ slowAnswerMs: 60_000 })

    expect(await ask('Honda EU2200i')).toMatchObject({ isGeneric: false })
    expect(await ask('Generic 3000')).toMatchObject({ isGeneric: true })
    await expect(ask('Error 500')).rejects.toThrow('Requested by the model')

    const giveUp = AbortSignal.timeout(200)
    const answer = await ask('Slow 100', giveUp).catch(() => undefined)
    expect(answer).toBeUndefined()
    // The stub was still waiting when the caller gave up.
    expect(giveUp.aborted).toBe(true)
  })
})

describe('queue', () => {
  let directory: string
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'ai-stub-'))
  })
  afterEach(() => rm(directory, { recursive: true }))

  it('writes the prompt and returns the answer file', async () => {
    const ask = await startStub({ queueDir: directory })
    const pending = ask('Honda EU2200i')

    const readQuestion = async () => {
      const [file] = await readdir(directory)
      return JSON.parse(await readFile(join(directory, file), 'utf8'))
    }
    let question:
      | {
          prompt: string
          responseSchema: { required: string[] }
          answerPath: string
        }
      | undefined
    while (!question) {
      await new Promise(resolve => setTimeout(resolve, 20))
      // Not there yet, or still being written.
      question = await readQuestion().catch(() => undefined)
    }
    expect(question.prompt).toContain('Generator: Honda EU2200i')
    expect(question.responseSchema.required).toContain('modelInfo')

    const answer = { modelInfo: 'From a file', isGeneric: false }
    await writeFile(question.answerPath, JSON.stringify(answer))
    expect(await pending).toEqual(answer)
  })
})
