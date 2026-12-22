import { DrizzleQueryError } from 'drizzle-orm'

import { describeServerError } from '../describe-server-error'

const FRAME = /^\s+at .*describe-server-error-test/

describe('describeServerError', () => {
  it('shows where an error was thrown', () => {
    const [summary, firstFrame] = describeServerError(
      new TypeError('unexpected bug')
    ).split('\n')

    expect(summary).toBe('TypeError: unexpected bug')
    expect(firstFrame).toMatch(FRAME)
  })

  it('summarizes the cause on the first line and shows its frames', () => {
    const cause = Object.assign(new Error('refused'), { code: '08006' })
    const [summary, ...rest] = describeServerError(
      new Error('query failed', { cause })
    ).split('\n')

    expect(summary).toBe('Error: query failed (cause: Error [08006]: refused)')
    const causeFrames = rest.slice(rest.indexOf('Caused by Error:') + 1)
    expect(rest).toContain('Caused by Error:')
    expect(causeFrames[0]).toMatch(FRAME)
  })

  it('never shows the bound parameters of a query, at any depth', () => {
    const failedQuery = new DrizzleQueryError(
      'select 1',
      ['secret', 'two lines\n    at secret address'],
      new Error('refused')
    )

    for (const error of [
      failedQuery,
      new Error('sign-in failed', { cause: failedQuery })
    ]) {
      const described = describeServerError(error)

      expect(described).toContain('Failed query: select 1')
      expect(described).toContain('refused')
      expect(described).toMatch(/^\s+at .*describe-server-error-test/m)
      expect(described).not.toContain('params:')
      expect(described).not.toContain('secret')
    }
  })

  it('renders other values as text', () => {
    expect(describeServerError('plain message')).toBe('plain message')
    expect(describeServerError({ status: 500 })).toBe('{"status":500}')
    expect(describeServerError(undefined)).toBe('undefined')
  })
})
