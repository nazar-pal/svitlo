/**
 * Renders a value for server logs. Drizzle puts the bound parameters of a
 * failed query in the error message, and those include password hashes, tokens
 * and user data, so they are cut off here.
 */
export function describeServerError(value: unknown): string {
  if (typeof value === 'string') return withoutQueryParams(value)
  if (!(value instanceof Error)) return JSON.stringify(value) ?? String(value)

  const code = 'code' in value ? ` [${String(value.code)}]` : ''
  const summary = `${value.name}${code}: ${withoutQueryParams(value.message)}`
  return value.cause === undefined
    ? summary
    : `${summary} (cause: ${describeServerError(value.cause)})`
}

function withoutQueryParams(message: string) {
  return message.split('\nparams:')[0]
}
