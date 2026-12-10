'use client';

import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { errorMessage } from '@/lib/api';
import { formatCategory } from '@/lib/format';
import { useCategories } from '@/lib/queries';
import { useUiStore } from '@/lib/ui-store';
import { cn } from '@/lib/utils';

// Rendered as the grid view's side panel, and inside the Filters popover elsewhere.
export function CategoryFilter({ className }: { className?: string }) {
  const headingId = useId();
  const { data, isPending, isError, error } = useCategories();
  const selected = useUiStore((s) => s.productCategories);
  const uncategorized = useUiStore((s) => s.productUncategorized);
  const toggleCategory = useUiStore((s) => s.toggleProductCategory);
  const setUncategorized = useUiStore((s) => s.setProductUncategorized);
  const clear = useUiStore((s) => s.clearProductFilters);
  const anySelected = selected.length > 0 || uncategorized;

  return (
    // Only the list scrolls, inside the box.
    <section
      aria-labelledby={headingId}
      className={cn('flex min-h-0 flex-col rounded-xl border', className)}
    >
      <div className="flex h-11 shrink-0 items-center justify-between px-3">
        <h2 id={headingId} className="text-sm font-medium">
          Category
        </h2>
        {anySelected && (
          <Button
            variant="ghost"
            size="sm"
            className="h-auto p-0 text-muted-foreground hover:bg-transparent hover:text-foreground"
            onClick={clear}
          >
            Clear
          </Button>
        )}
      </div>
      {isPending ? (
        <div className="space-y-2 px-3 pb-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-5 w-full" />
          ))}
        </div>
      ) : isError ? (
        <p className="px-3 pb-3 text-sm text-destructive">{errorMessage(error)}</p>
      ) : data.length === 0 ? (
        <p className="px-3 pb-3 text-sm text-muted-foreground">No categories yet.</p>
      ) : (
        <ul className="flex min-h-0 flex-col gap-1 overflow-y-auto px-1.5 pb-2">
          {data.map(({ category, count }) => (
            <li key={category ?? '__uncategorized'}>
              <label className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1.5 text-sm transition-colors hover:bg-muted">
                <Checkbox
                  checked={category === null ? uncategorized : selected.includes(category)}
                  onCheckedChange={() =>
                    category === null ? setUncategorized(!uncategorized) : toggleCategory(category)
                  }
                />
                <span className="flex-1 truncate">
                  {category === null ? 'Uncategorized' : formatCategory(category)}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
