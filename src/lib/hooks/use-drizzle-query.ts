import { toCompilableQuery } from '@powersync/drizzle-driver'
import type { AdditionalOptions } from '@powersync/react-native'
import { useQuery } from '@powersync/react-native'
import type {
  DifferentialHookOptions,
  QueryResult,
  ReadonlyQueryResult
} from '@powersync/react/lib/hooks/watched/watch-types'
import type { Query } from 'drizzle-orm'
import { db as drizzleDb } from '../powersync/database'

/**
 * useDrizzleQuery — ergonomic Drizzle + PowerSync hook
 *
 * Why: PowerSync's `useQuery` accepts either a SQL string or a CompilableQuery. Drizzle
 * query builders produce an object with `execute()` and `toSQL()` — which needs to be
 * wrapped with `toCompilableQuery` before passing to `useQuery`.
 *
 * This helper centralizes that conversion while preserving full static typing for
 * your Drizzle row type. It mirrors `useQuery`'s overloads, so you get the same return
 * types you expect depending on the options you pass. The first parameter can be either
 * a Drizzle query object, a factory function `(db) => drizzleQuery`, or `undefined` to
 * defer execution (nothing runs and `data` is empty).
 *
 * ----------------------------------------------------------------------------
 * Before (without this hook)
 * ----------------------------------------------------------------------------
 *
 * ```ts
 * import { toCompilableQuery } from '@powersync/drizzle-driver'
 * import { useQuery } from '@powersync/react-native'
 * import { db } from '@/lib/powersync/database'
 * import { generators } from '@/data/client/db-schema'
 * import { eq } from 'drizzle-orm'
 *
 * const query = db.query.generators.findMany({ where: eq(generators.organizationId, organizationId) })
 * const { data, isLoading } = useQuery(toCompilableQuery(query))
 * ```
 *
 * ----------------------------------------------------------------------------
 * After (with this hook)
 * ----------------------------------------------------------------------------
 *
 * ```ts
 * import { useDrizzleQuery } from '@/lib/hooks/use-drizzle-query'
 * import { db } from '@/lib/powersync/database'
 * import { generators } from '@/data/client/db-schema'
 * import { eq } from 'drizzle-orm'
 *
 * const query = db.query.generators.findMany({ where: eq(generators.organizationId, organizationId) })
 * const { data, isLoading } = useDrizzleQuery(query)
 * ```
 *
 * ----------------------------------------------------------------------------
 * Alternative: Pass a factory function
 * ----------------------------------------------------------------------------
 *
 * Useful when you prefer to avoid assembling the query inline:
 *
 * ```ts
 * const { data } = useDrizzleQuery((db) =>
 *   db.query.generators.findMany({ where: eq(generators.organizationId, organizationId) })
 * )
 * ```
 *
 * Differential + factory example:
 *
 * ```ts
 * const { data } = useDrizzleQuery(
 *   (db) => db.query.generators.findMany({ where: eq(generators.organizationId, organizationId) }),
 *   {
 *     rowComparator: {
 *       keyBy: (row) => row.id,
 *       compareBy: (row) => JSON.stringify(row)
 *     }
 *   }
 * ) // data: readonly Readonly<RowType>[]
 * ```
 *
 * ----------------------------------------------------------------------------
 * Conditional/deferred execution
 * ----------------------------------------------------------------------------
 *
 * Pass `undefined` when you don't have parameters yet; no query runs, `data` is empty
 * and `isLoading` is false.
 *
 * ```ts
 * const result = useDrizzleQuery(undefined)
 * // or
 * const result = useDrizzleQuery(condition ? query : undefined)
 * ```
 *
 * ----------------------------------------------------------------------------
 * Fetching state
 * ----------------------------------------------------------------------------
 *
 * For watched queries, `isFetching` stays false unless you pass `reportFetching: true`.
 * Reporting it adds renders on every write, even when a differential result is unchanged.
 *
 * ----------------------------------------------------------------------------
 * Differential vs non-differential usage
 * ----------------------------------------------------------------------------
 *
 * - Non-differential (default): Returns a mutable `QueryResult<RowType>` with `RowType[]`.
 *
 * ```ts
 * const { data } = useDrizzleQuery(query) // data: RowType[]
 * ```
 *
 * - Differential (with `rowComparator`): Returns a `ReadonlyQueryResult<RowType>` where
 *   the array and row objects are read-only, and stable references are preserved across
 *   emissions for unchanged rows.
 *
 * ```ts
 * const { data } = useDrizzleQuery(query, {
 *   rowComparator: {
 *     keyBy: (row) => row.id,
 *     compareBy: (row) => JSON.stringify(row)
 *   }
 * }) // data: readonly Readonly<RowType>[]
 * ```
 *
 * ----------------------------------------------------------------------------
 * Why there appear to be multiple "exports"
 * ----------------------------------------------------------------------------
 *
 * You will see this function declared multiple times below. This is a TypeScript
 * overload pattern:
 *
 * - Non-differential with a Drizzle query or `undefined` → returns `QueryResult<RowType>`
 * - Non-differential with a factory `(db) => query` → returns `QueryResult<RowType>`
 * - Differential with a Drizzle query or `undefined` → returns `ReadonlyQueryResult<RowType>`
 * - Differential with a factory `(db) => query` → returns `ReadonlyQueryResult<RowType>`
 * - And then a single implementation that calls `useQuery` exactly once
 *
 * Only the implementation at the bottom is emitted at runtime; the overloads above are
 * type-only and exist to give you precise return types at compile-time.
 */
export interface DrizzleCompilable<RowType> {
  execute: () => Promise<RowType | RowType[]>
  toSQL: () => Query
}

type DbInstance = typeof drizzleDb

// Never executed, because `useQuery` is inactive while a query is deferred.
const DEFERRED_QUERY = 'SELECT 0 WHERE 0'

const DEFERRED_RESULT: QueryResult<never> = {
  data: [],
  isLoading: false,
  isFetching: false,
  error: undefined
}

export function useDrizzleQuery<RowType>(
  query: DrizzleCompilable<RowType> | undefined,
  options?: AdditionalOptions
): QueryResult<RowType>

export function useDrizzleQuery<RowType>(
  factory: (db: DbInstance) => DrizzleCompilable<RowType>,
  options?: AdditionalOptions
): QueryResult<RowType>

export function useDrizzleQuery<RowType>(
  query: DrizzleCompilable<RowType> | undefined,
  options?: DifferentialHookOptions<RowType>
): ReadonlyQueryResult<RowType>

export function useDrizzleQuery<RowType>(
  factory: (db: DbInstance) => DrizzleCompilable<RowType>,
  options?: DifferentialHookOptions<RowType>
): ReadonlyQueryResult<RowType>

export function useDrizzleQuery<RowType>(
  queryOrFactory:
    | DrizzleCompilable<RowType>
    | ((db: DbInstance) => DrizzleCompilable<RowType>)
    | undefined,
  options?: AdditionalOptions | DifferentialHookOptions<RowType>
): QueryResult<RowType> | ReadonlyQueryResult<RowType> {
  const resolvedQuery: DrizzleCompilable<RowType> | undefined =
    typeof queryOrFactory === 'function'
      ? queryOrFactory(drizzleDb)
      : queryOrFactory

  const result = useQuery<RowType>(
    resolvedQuery ? toCompilableQuery(resolvedQuery) : DEFERRED_QUERY,
    [],
    {
      reportFetching: false,
      ...options,
      active: resolvedQuery !== undefined && options?.active !== false
    }
  )

  // An inactive `useQuery` keeps the rows it loaded last. Here they belong to
  // parameters that are gone, such as a signed-out user or a deselected org.
  return resolvedQuery ? result : DEFERRED_RESULT
}
