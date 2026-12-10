'use client';

import { PackageIcon, SearchXIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { useUiStore } from '@/lib/ui-store';

// The products page's empty state, shared by the grid and the table view.
export function ProductsEmpty({ filtered, className }: { filtered: boolean; className?: string }) {
  const setSearch = useUiStore((s) => s.setProductSearch);
  const clearFilters = useUiStore((s) => s.clearProductFilters);

  if (!filtered) {
    return (
      <Empty className={className}>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <PackageIcon />
          </EmptyMedia>
          <EmptyTitle>No products yet</EmptyTitle>
          <EmptyDescription>
            Import the DummyJSON catalogue, or add a product yourself.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <Empty className={className}>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SearchXIcon />
        </EmptyMedia>
        <EmptyTitle>No matching products</EmptyTitle>
        <EmptyDescription>
          Nothing matches your search and categories. Try other words, or clear them.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button
          variant="outline"
          onClick={() => {
            setSearch('');
            clearFilters();
          }}
        >
          Clear search and filters
        </Button>
      </EmptyContent>
    </Empty>
  );
}
