import { useQuery } from '@powersync/react-native'

/** Local changes that the server has not answered yet. */
export function usePendingChangesCount(): number {
  const { data } = useQuery<{ count: number }>(
    'SELECT COUNT(*) as count FROM ps_crud'
  )
  return data[0]?.count ?? 0
}
