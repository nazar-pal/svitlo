const CORE_VARIABLES = {
  DATABASE_URL: 'postgresql://user:password@localhost/db',
  BETTER_AUTH_SECRET: 'secret',
  POWERSYNC_URL: 'https://powersync.example.test',
  POWERSYNC_PRIVATE_KEY: 'x'.repeat(32)
}

const originalEnv = process.env

beforeEach(() => {
  jest.resetModules()
  // Keep the developer's real .env.local out of the test.
  jest.spyOn(process, 'loadEnvFile').mockImplementation(() => {})
})
afterEach(() => {
  process.env = originalEnv
  jest.restoreAllMocks()
})

function loadEnv(variables: Record<string, string>) {
  process.env = { ...variables, NODE_ENV: 'test' }
  return jest.requireActual<typeof import('@/env')>('@/env').env
}

describe('env', () => {
  it('loads without the keys that only serve optional features', () => {
    const env = loadEnv(CORE_VARIABLES)

    expect(env.DATABASE_URL).toBe(CORE_VARIABLES.DATABASE_URL)
    expect(env.GOOGLE_GENERATIVE_AI_API_KEY).toBeUndefined()
    expect(env.RESEND_API_KEY).toBeUndefined()
    expect(env.APPLE_PRIVATE_KEY).toBeUndefined()
  })

  it('still refuses to load without a core variable', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const { DATABASE_URL: _, ...incomplete } = CORE_VARIABLES

    expect(() => loadEnv(incomplete)).toThrow('Invalid environment variables')
  })
})
