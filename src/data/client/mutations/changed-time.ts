/**
 * The new time, or `undefined` (a column Drizzle leaves out of the update) when
 * it is the stored instant. PowerSync uploads every column whose text changed,
 * and synced timestamps are padded to microseconds, so writing back an untouched
 * time would overwrite a correction made on another device.
 */
export function changedTime(
  stored: string | null,
  input: string
): string | undefined {
  if (stored !== null && Date.parse(stored) === Date.parse(input))
    return undefined
  return input
}
