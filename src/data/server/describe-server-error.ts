/**
 * Renders a value for server logs: a summary, then for an error the stack
 * frames of it and its causes. Drizzle puts the bound parameters of a failed
 * query in the error message, and those include password hashes, tokens and
 * user data, so they are cut off here.
 */
export function describeServerError(value: unknown): string {
  if (!(value instanceof Error)) return summarize(value)
  return [summarize(value), ...stackFrames(value)].join('\n')
}

function summarize(value: unknown): string {
  if (typeof value === 'string') return withoutQueryParams(value)
  if (!(value instanceof Error)) return JSON.stringify(value) ?? String(value)

  const code = 'code' in value ? ` [${String(value.code)}]` : ''
  const summary = `${value.name}${code}: ${withoutQueryParams(value.message)}`
  return value.cause === undefined
    ? summary
    : `${summary} (cause: ${summarize(value.cause)})`
}

function withoutQueryParams(message: string) {
  return message.split('\nparams:')[0]
}

// `stack` repeats the full message, and a parameter can contain a line that
// looks like a frame, so only what follows the message is safe to log.
function stackFrames({ message, stack = '', cause }: Error): string[] {
  const messageStart = stack.indexOf(message)
  const frames =
    messageStart === -1
      ? []
      : stack
          .slice(messageStart + message.length)
          .split('\n')
          .filter(line => /^\s+at /.test(line))
  return cause instanceof Error
    ? [...frames, `Caused by ${cause.name}:`, ...stackFrames(cause)]
    : frames
}
