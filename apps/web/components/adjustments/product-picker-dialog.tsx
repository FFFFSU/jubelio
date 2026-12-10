'use client';

import { PackageIcon, SearchXIcon, XIcon } from 'lucide-react';
import { useState } from 'react';
import { ProductsTable } from '@/components/products/products-table';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { SearchField } from '@/components/search-field';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { NO_FILTER, useProductsPage, type ProductSort } from '@/lib/queries';
import type { ProductListItem } from '@/lib/types';
import { useUiStore } from '@/lib/ui-store';

type Picked = Pick<ProductListItem, 'sku' | 'title'>;

export function ProductPickerDialog({
  selected,
  onSelect,
}: {
  selected: Picked | null;
  onSelect: (product: Picked) => void;
}) {
  const open = useUiStore((s) => s.productPickerOpen);
  const setOpen = useUiStore((s) => s.setProductPickerOpen);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && setOpen(false)}>
      {/* Our own header row: close (x) on the left, Done on the right. */}
      <DialogContent showCloseButton={false} className="flex h-[85dvh] flex-col sm:max-w-4xl">
        {/* Mounted only while open, so search, page and the pending choice reset each time. */}
        {open && (
          <PickerBody
            selected={selected}
            onSelect={(product) => {
              onSelect(product);
              setOpen(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function PickerBody({
  selected,
  onSelect,
}: {
  selected: Picked | null;
  onSelect: (product: Picked) => void;
}) {
  // Clicking a row only marks it; Done applies it, closing without Done discards it.
  const [pending, setPending] = useState(selected);
  const [search, setSearch] = useState('');
  const [pageIndex, setPageIndex] = useState(0);
  const [sort, setSort] = useState<ProductSort>(null);
  const q = useDebouncedValue(search.trim(), 300);
  const query = useProductsPage({ ...NO_FILTER, q, sort }, pageIndex);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-start gap-2">
        <DialogClose render={<Button variant="ghost" size="icon-sm" className="-ml-1" />}>
          <XIcon />
          <span className="sr-only">Close</span>
        </DialogClose>
        <DialogHeader className="min-w-0 flex-1">
          <DialogTitle>Choose a product</DialogTitle>
          <DialogDescription>
            Search by SKU or title, pick a row, then press Done.
          </DialogDescription>
        </DialogHeader>
        <Button disabled={!pending} onClick={() => pending && onSelect(pending)}>
          Done
        </Button>
      </div>
      <SearchField
        autoFocus
        aria-label="Search products by SKU or title"
        placeholder="Search SKU or title…"
        value={search}
        onValueChange={(value) => {
          setSearch(value);
          setPageIndex(0);
        }}
      />
      {/* The choice stays visible whatever page or search the table is on. */}
      {pending && (
        <p className="truncate text-sm">
          <span className="text-muted-foreground">Selected: </span>
          <span className="font-medium">{pending.sku}</span>
          <span className="text-muted-foreground"> · {pending.title}</span>
        </p>
      )}
      <ProductsTable
        query={query}
        columns={['sku', 'title', 'stock']}
        pageIndex={pageIndex}
        onPageChange={setPageIndex}
        onRowClick={setPending}
        selectedSku={pending?.sku ?? null}
        sort={sort}
        onSortChange={(next) => {
          setSort(next);
          setPageIndex(0);
        }}
        rowLabel={(product) => `Choose ${product.sku}`}
        empty={
          q ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <SearchXIcon />
                </EmptyMedia>
                <EmptyTitle>No matching products</EmptyTitle>
                <EmptyDescription>
                  Nothing matches &ldquo;{q}&rdquo;. Try other words.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearch('');
                    setPageIndex(0);
                  }}
                >
                  Clear search
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <PackageIcon />
                </EmptyMedia>
                <EmptyTitle>No products yet</EmptyTitle>
                <EmptyDescription>
                  Import or add products on the Products page first.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          )
        }
      />
    </div>
  );
}
