/**
 * Parses a decimal typed by the user, accepting a comma separator because the
 * Ukrainian decimal pad has no dot. Returns NaN for anything else, so the form
 * schemas reject it, where `parseFloat` would silently truncate the value.
 */
export function parseDecimal(input: string): number {
  const normalized = input.trim().replace(',', '.')
  if (!/^(\d+\.?\d*|\.\d+)$/.test(normalized)) return NaN
  return Number(normalized)
}
