/**
 * Stands in for the Gemini API during development and e2e runs, so nothing
 * reaches Google. Start the app server with AI_STUB_URL=http://localhost:8790.
 *
 *   bun run scripts/ai-stub-server.ts [--port 8790]
 *     Answers from fixtures, picked by a word in the generator model:
 *     "generic" (no data found), "error" (HTTP 500), "slow" (answers after
 *     60 seconds, so the server gives up first and the app says the AI is
 *     unavailable); anything else succeeds.
 *
 *   bun run scripts/ai-stub-server.ts --queue .expo/ai-queue [--port 8790]
 *     Writes <id>.prompt.json and waits for <id>.answer.json next to it, which
 *     must hold a JSON object matching `responseSchema` in the prompt file. The
 *     id depends only on the prompt, so an answer that comes after the server
 *     gave up is used when the same request is made again.
 */
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse
} from 'node:http'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'

import { z } from 'zod'

const DEFAULT_PORT = 8790
const SLOW_ANSWER_MS = 60_000
const QUEUE_POLL_MS = 500

const generateContentSchema = z.object({
  contents: z.array(
    z.object({ parts: z.array(z.object({ text: z.string().default('') })) })
  ),
  systemInstruction: z.unknown().optional(),
  generationConfig: z
    .object({ responseJsonSchema: z.unknown().optional() })
    .default({})
})

const researchedPlan = {
  maxConsecutiveRunHours: 10,
  requiredRestHours: 2,
  tasks: [
    {
      taskName: 'Stub oil change',
      description: 'Drain and replace the engine oil',
      triggerType: 'whichever_first',
      triggerHoursInterval: 100,
      triggerCalendarDays: 180,
      isOneTime: false
    },
    {
      taskName: 'Stub break-in oil change',
      description: 'First oil change after break-in',
      triggerType: 'hours',
      triggerHoursInterval: 20,
      triggerCalendarDays: null,
      isOneTime: true
    }
  ],
  sources: ['https://example.com/stub-manual'],
  modelInfo: 'Answered by the local AI stub',
  isGeneric: false
}

const genericPlan = {
  ...researchedPlan,
  tasks: [
    {
      taskName: 'Stub generic check',
      description: 'General inspection',
      triggerType: 'calendar',
      triggerHoursInterval: null,
      triggerCalendarDays: 90,
      isOneTime: false
    }
  ],
  sources: [],
  isGeneric: true
}

interface StubOptions {
  /** Answer from files in this directory instead of the fixtures. */
  queueDir?: string
  slowAnswerMs?: number
}

export function createAiStubServer(options: StubOptions = {}): Server {
  return createServer((request, response) => {
    answer(request, response, options).catch(error =>
      sendError(response, 400, String(error))
    )
  })
}

async function answer(
  request: IncomingMessage,
  response: ServerResponse,
  { queueDir, slowAnswerMs = SLOW_ANSWER_MS }: StubOptions
) {
  const abandoned = new AbortController()
  response.on('close', () => abandoned.abort())

  if (!request.url?.endsWith(':generateContent'))
    return sendError(response, 404, 'The stub only serves generateContent')

  const chunks: Buffer[] = []
  for await (const chunk of request) chunks.push(chunk)
  const body = generateContentSchema.parse(
    JSON.parse(Buffer.concat(chunks).toString())
  )
  const prompt = body.contents
    .flatMap(content => content.parts.map(part => part.text))
    .join('\n')

  if (queueDir) {
    const plan = await waitForQueuedAnswer(queueDir, abandoned.signal, {
      prompt,
      systemInstruction: body.systemInstruction,
      responseSchema: body.generationConfig.responseJsonSchema
    })
    if (plan !== null) sendPlan(response, plan)
    return
  }

  const model = /^Generator: (.*)$/m.exec(prompt)?.[1].toLowerCase() ?? ''
  console.log(`[ai-stub] ${model}`)

  if (model.includes('error'))
    return sendError(response, 500, 'Requested by the model name')
  if (model.includes('generic')) return sendPlan(response, genericPlan)
  if (model.includes('slow'))
    await sleep(slowAnswerMs, undefined, { signal: abandoned.signal }).catch(
      () => {}
    )
  if (!abandoned.signal.aborted) sendPlan(response, researchedPlan)
}

/** Resolves to null once the server has given up on the request. */
async function waitForQueuedAnswer(
  directory: string,
  abandoned: AbortSignal,
  question: {
    prompt: string
    systemInstruction: unknown
    responseSchema: unknown
  }
): Promise<unknown> {
  const id = createHash('sha256')
    .update(question.prompt)
    .digest('hex')
    .slice(0, 12)
  const answerPath = join(directory, `${id}.answer.json`)

  await mkdir(directory, { recursive: true })
  await writeFile(
    join(directory, `${id}.prompt.json`),
    JSON.stringify({ ...question, answerPath }, null, 2)
  )
  console.log(`[ai-stub] waiting for ${answerPath}`)

  while (!abandoned.aborted) {
    try {
      return JSON.parse(await readFile(answerPath, 'utf8'))
    } catch {
      // Not there yet, or still being written.
      await sleep(QUEUE_POLL_MS)
    }
  }
  return null
}

function sendPlan(response: ServerResponse, plan: unknown) {
  sendJson(response, 200, {
    candidates: [
      {
        index: 0,
        content: { role: 'model', parts: [{ text: JSON.stringify(plan) }] },
        finishReason: 'STOP'
      }
    ],
    usageMetadata: {
      promptTokenCount: 0,
      candidatesTokenCount: 0,
      totalTokenCount: 0
    }
  })
}

function sendError(response: ServerResponse, code: number, message: string) {
  sendJson(response, code, { error: { code, message, status: 'STUB_ERROR' } })
}

function sendJson(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { 'content-type': 'application/json' })
  response.end(JSON.stringify(body))
}

function main() {
  const { values } = parseArgs({
    options: { port: { type: 'string' }, queue: { type: 'string' } }
  })
  const port = Number(values.port ?? DEFAULT_PORT)

  createAiStubServer({ queueDir: values.queue }).listen(port, 'localhost', () =>
    console.log(
      `[ai-stub] ${values.queue ? `queue in ${values.queue}` : 'fixtures'} on http://localhost:${port}`
    )
  )
}

if (process.argv[1]?.endsWith('ai-stub-server.ts')) main()
