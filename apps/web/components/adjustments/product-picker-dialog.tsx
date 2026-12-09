'use client';

import {
  createColumnHelper,
  rowPaginationFeature,
  tableFeatures,
  useTable,
  type PaginationState,
} from '@tanstack/react-table';
import { useMemo, useState } from 'react';
import { TablePagination } from '@/components/table-pagination';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { errorMessage } from '@/lib/api';
import { PICKER_PER_PAGE, useProductPicker } from '@/lib/queries';
import type { ProductListItem } from '@/lib/types';
import { useUiStore } from '@/lib/ui-store';
import { cn } from '@/lib/utils';

const features = tableFeatures({ rowPaginationFeature });
const helper = createColumnHelper<typeof features, ProductListItem>();
const columns = helper.columns([
  helper.accessor('sku', { header: 'SKU' }),
  helper.accessor('title', { header: 'Title' }),
  helper.accessor('stock', { header: 'Stock' }),
]);
const emptyRows: ProductListItem[] = [];

export function ProductPickerDialog({
  onSelect,
}: {
  onSelect: (product: ProductListItem) => void;
}) {
  const open = useUiStore((s) => s.productPickerOpen);
  const setOpen = useUiStore((s) => s.setProductPickerOpen);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && setOpen(false)}>
      <DialogContent className="flex h-[85dvh] flex-col sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Choose a product</DialogTitle>
          <DialogDescription>Search by SKU or title, then pick a row.</DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so search and page reset each time. */}
        {open && (
          <PickerBody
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

function PickerBody({ onSelect }: { onSelect: (product: ProductListItem) => void }) {
  const [search, setSearch] = useState('');
  const [pageIndex, setPageIndex] = useState(0);
  const q = useDebouncedValue(search.trim(), 300);
  const query = useProductPicker(q, pageIndex);
  const total = query.data?.meta.total;

  const pagination = useMemo<PaginationState>(
    () => ({ pageIndex, pageSize: PICKER_PER_PAGE }),
    [pageIndex],
  );
  const table = useTable({
    features,
    columns,
    data: query.data?.data ?? emptyRows,
    rowCount: total ?? 0,
    getRowId: (row) => row.sku,
    manualPagination: true,
    autoResetPageIndex: false,
    state: { pagination },
    onPaginationChange: (updater) =>
      setPageIndex((typeof updater === 'function' ? updater(pagination) : updater).pageIndex),
  });
  const rows = table.getRowModel().rows;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <Input
        autoFocus
        aria-label="Search products by SKU or title"
        placeholder="Search SKU or title…"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setPageIndex(0);
        }}
      />
      <div
        className={cn(
          // Only the table body scrolls: the table's own container fills this frame and the head sticks.
          'flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border transition-opacity [&>[data-slot=table-container]]:flex-1',
          query.isPlaceholderData && 'opacity-60',
        )}
      >
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-secondary shadow-[0_1px_0_var(--color-border)]">
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    className={cn(header.column.id === 'stock' && 'text-right')}
                  >
                    {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody className="[&_tr:last-child]:border-b">
            {query.isPending ? (
              Array.from({ length: 5 }, (_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={columns.length}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : query.isError ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="py-8 text-center text-destructive">
                  {errorMessage(query.error)}
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="py-8 text-center text-muted-foreground"
                >
                  {q ? `No products match "${q}".` : 'No products yet.'}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow
                  key={row.id}
                  tabIndex={0}
                  aria-label={`Choose ${row.original.sku}`}
                  className="cursor-pointer focus-visible:bg-muted focus-visible:outline-none"
                  onClick={() => onSelect(row.original)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelect(row.original);
                    }
                  }}
                >
                  {row.getAllCells().map((cell) => (
                    <TableCell
                      key={cell.id}
                      className={cn(
                        cell.column.id === 'stock' && 'text-right tabular-nums',
                        cell.column.id === 'title' && 'max-w-64 truncate',
                      )}
                    >
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      <TablePagination
        pageIndex={pageIndex}
        pageCount={table.getPageCount()}
        total={total}
        noun="products"
        canPrevious={table.getCanPreviousPage()}
        canNext={table.getCanNextPage()}
        onPrevious={() => table.previousPage()}
        onNext={() => table.nextPage()}
      />
    </div>
  );
}
