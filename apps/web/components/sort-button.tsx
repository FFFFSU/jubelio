import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from 'lucide-react';
import type { Sort } from '@/lib/queries';
import { cn } from '@/lib/utils';

// Clicking a column cycles: ascending → descending → off (back to the default order).
export function nextSort<K extends string>(sort: Sort<K> | null, key: K): Sort<K> | null {
  if (sort?.key !== key) return { key, order: 'asc' };
  return sort.order === 'asc' ? { key, order: 'desc' } : null;
}

// For the <th>'s aria-sort.
export function ariaSort(sort: Sort<string> | null, key: string) {
  if (sort?.key !== key) return undefined;
  return sort.order === 'asc' ? 'ascending' : 'descending';
}

export function SortButton<K extends string>({
  label,
  columnKey,
  sort,
  onSortChange,
}: {
  label: string;
  columnKey: K;
  sort: Sort<K> | null;
  onSortChange: (sort: Sort<K> | null) => void;
}) {
  const active = sort?.key === columnKey;
  const Icon = !active ? ArrowUpDownIcon : sort.order === 'asc' ? ArrowUpIcon : ArrowDownIcon;
  return (
    <button
      type="button"
      className="-mx-1 inline-flex cursor-pointer items-center gap-1 rounded-md px-1 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      onClick={() => onSortChange(nextSort(sort, columnKey))}
    >
      {label}
      <Icon className={cn('size-3.5', !active && 'text-muted-foreground/60')} aria-hidden />
    </button>
  );
}
