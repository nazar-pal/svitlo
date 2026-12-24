import type { AdditionalOptions } from '@powersync/react-native'
import { useState } from 'react'

import { useAuthedParams } from './use-authed-params'
import { type DrizzleCompilable, useDrizzleQuery } from './use-drizzle-query'

interface AuthedEntity<T> {
  userId: string
  entity: T
}

/**
 * Loads the row a form edits. If a sync deletes the row while the form is open,
 * the last loaded version stays, so the typed input is not lost and saving it
 * says that the row is gone. One of `keys` has to hold the id of the row.
 */
export function useAuthedEntity<
  const K extends string,
  T extends { id: string }
>(
  keys: readonly K[],
  load: (params: Record<K, string>) => DrizzleCompilable<T>,
  options?: AdditionalOptions
): AuthedEntity<T> | null {
  const ctx = useAuthedParams(keys)
  const { data } = useDrizzleQuery<T>(
    ctx ? load(ctx.params) : undefined,
    options
  )
  const loaded = data[0]
  const [entity, setEntity] = useState(loaded)
  if (loaded && loaded !== entity) setEntity(loaded)

  if (!ctx || !entity) return null
  // After the params change, `entity` is the previous row until the new one
  // loads, and stays so if there is no such row.
  if (!keys.some(key => ctx.params[key] === entity.id)) return null
  return { userId: ctx.userId, entity }
}
