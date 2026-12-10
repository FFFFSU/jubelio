export type SortOrder = 'asc' | 'desc';

export interface SortQuery<K extends string> {
  sort?: K;
  order?: SortOrder;
}

// Querystring props for ?sort=<key>&order=asc|desc. Only the listed keys are accepted.
export function sortQuerySchema(keys: readonly string[]) {
  return {
    sort: { type: 'string', enum: keys },
    order: { type: 'string', enum: ['asc', 'desc'] },
  };
}

// Builds an ORDER BY from a whitelisted key → SQL expression map, so nothing from the request is
// spliced into SQL. Without a sort key, falls back to `fallback`. `tieBreak` keeps pages stable.
export function orderBy<K extends string>(
  columns: Record<K, string>,
  { sort, order = 'asc' }: SortQuery<K>,
  fallback: string,
  tieBreak: string,
): string {
  if (!sort) return `ORDER BY ${fallback}`;
  const direction = order === 'desc' ? 'DESC' : 'ASC';
  return `ORDER BY ${columns[sort]} ${direction}, ${tieBreak}`;
}
