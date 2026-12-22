/**
 * Parses a decimal typed by the user, accepting a comma separator because the
 * Ukrainian decimal pad has no dot. Returns null for anything else, so callers
 * never save a silently truncated value the way `parseFloat` would.
 */
export function parseDecimal(input: string): number | null {
  const normalized = input.trim().replace(',', '.')
  if (!/^(\d+\.?\d*|\.\d+)$/.test(normalized)) return null
  return Number(normalized)
}
