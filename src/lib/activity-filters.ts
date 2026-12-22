export const FILTERS = ['all', 'sessions', 'maintenance'] as const
export type Filter = (typeof FILTERS)[number]
