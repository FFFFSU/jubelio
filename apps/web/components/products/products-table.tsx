'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import {
  createColumnHelper,
  rowPaginationFeature,
  tableFeatures,
  useTable,
  type PaginationState,
} from '@tanstack/react-table';
import { useMemo } from 'react';
import { ariaSort, SortButton } from '@/components/sort-button';
import { TablePagination } from '@/components/table-pagination';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { errorMessage } from '@/lib/api';
import { formatCategory, formatMoney } from '@/lib/format';
import { PRODUCT_TABLE_PER_PAGE, type ProductSort } from '@/lib/queries';
import type { Page, ProductListItem } from '@/lib/types';
import { cn } from '@/lib/utils';

const features = tableFeatures({ rowPaginationFeature });
const helper = createColumnHelper<typeof features, ProductListItem>();
const allColumns = helper.columns([
  helper.accessor('sku', {
    id: 'sku',
    header: 'SKU',
  }),
  helper.accessor('title', {
    id: 'title',
    header: 'Title',
  }),
  helper.accessor('category', {
    id: 'category',
    header: 'Category',
    cell: (info) => {
      const category = info.getValue();
      return category ? (
        formatCategory(category)
      ) : (
        <span className="text-muted-foreground">Uncategorized</span>
      );
    },
  }),
  helper.accessor('price', {
    id: 'price',
    header: 'Price',
    cell: (info) => formatMoney(info.getValue()),
  }),
  helper.accessor('stock', {
    id: 'stock',
    header: 'Stock',
  }),
]);

export type ProductColumn = 'sku' | 'title' | 'category' | 'price' | 'stock';
const RIGHT_ALIGNED = new Set(['price', 'stock']);
const SORTABLE = new Set<string>([
  'sku',
  'title',
  'price',
  'stock',
] satisfies NonNullable<ProductSort>['key'][]);
const emptyRows: ProductListItem[] = [];

interface ProductsTableProps {
  query: UseQueryResult<Page<ProductListItem>>;
  columns: ProductColumn[];
  pageIndex: number;
  onPageChange: (pageIndex: number) => void;
  onRowClick: (product: ProductListItem) => void;
  rowLabel: (product: ProductListItem) => string;
  empty: React.ReactNode; // shown in the body when there are no rows
  // Set (even to null) to show a leading radio column marking this SKU as the current choice.
  selectedSku?: string | null;
  // Pass both to make the SKU, title, price and stock headers sortable (server-side).
  sort?: ProductSort;
  onSortChange?: (sort: ProductSort) => void;
}

// The products page's table view and the adjustment product picker share this table.
// It fills its parent's height; only the body scrolls.
export function ProductsTable(props: ProductsTableProps) {
  const { query, pageIndex, onPageChange, onRowClick, rowLabel, empty, selectedSku } = props;
  const { sort = null, onSortChange } = props;
  const selectable = selectedSku !== undefined;
  const total = query.data?.meta.total;
  const columnKey = props.columns.join();
  // Every column sets an explicit id, so filtering by it is safe.
  const columns = useMemo(
    () => allColumns.filter((c) => columnKey.split(',').includes(c.id!)),
    [columnKey],
  );

  const pagination = useMemo<PaginationState>(
    () => ({ pageIndex, pageSize: PRODUCT_TABLE_PER_PAGE }),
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
      onPageChange((typeof updater === 'function' ? updater(pagination) : updater).pageIndex),
  });
  const rows = table.getRowModel().rows;
  const colCount = columns.length + (selectable ? 1 : 0);

  return (
    <>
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
                {selectable && (
                  <TableHead className="w-10">
                    <span className="sr-only">Selected</span>
                  </TableHead>
                )}
                {group.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    aria-sort={onSortChange ? ariaSort(sort, header.column.id) : undefined}
                    className={cn(RIGHT_ALIGNED.has(header.column.id) && 'text-right')}
                  >
                    {onSortChange && SORTABLE.has(header.column.id) ? (
                      <SortButton
                        label={header.column.columnDef.header as string}
                        columnKey={header.column.id as NonNullable<ProductSort>['key']}
                        sort={sort}
                        onSortChange={onSortChange}
                      />
                    ) : header.isPlaceholder ? null : (
                      <table.FlexRender header={header} />
                    )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody className="[&_tr:last-child]:border-b">
            {query.isPending ? (
              Array.from({ length: 5 }, (_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={colCount}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : query.isError ? (
              <TableRow>
                <TableCell colSpan={colCount} className="py-8 text-center">
                  <p className="mb-3 text-destructive">{errorMessage(query.error)}</p>
                  <Button variant="outline" size="sm" onClick={() => query.refetch()}>
                    Try again
                  </Button>
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              // hover:bg-transparent: the empty state is not a row you can pick.
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={colCount} className="whitespace-normal">
                  {empty}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => {
                const selected = selectable && row.original.sku === selectedSku;
                return (
                  <TableRow
                    key={row.id}
                    tabIndex={0}
                    aria-label={rowLabel(row.original)}
                    aria-selected={selectable ? selected : undefined}
                    className={cn(
                      'group cursor-pointer focus-visible:bg-muted focus-visible:outline-none',
                      selected &&
                        'bg-primary/10 font-semibold hover:bg-primary/15 focus-visible:bg-primary/15',
                    )}
                    onClick={() => onRowClick(row.original)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onRowClick(row.original);
                      }
                    }}
                  >
                    {selectable && (
                      <TableCell className="w-10">
                        <RadioIndicator checked={selected} />
                      </TableCell>
                    )}
                    {row.getAllCells().map((cell) => (
                      <TableCell
                        key={cell.id}
                        className={cn(
                          RIGHT_ALIGNED.has(cell.column.id) && 'text-right tabular-nums',
                          cell.column.id === 'title' &&
                            'max-w-64 truncate font-medium underline-offset-4 group-hover:underline group-aria-selected:font-semibold',
                        )}
                      >
                        <table.FlexRender cell={cell} />
                      </TableCell>
                    ))}
                  </TableRow>
                );
              })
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
    </>
  );
}

// Looks like a radio button; the row itself is what you click, so this is only an indicator.
function RadioIndicator({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-4 items-center justify-center rounded-full border',
        checked ? 'border-primary' : 'border-input',
      )}
    >
      {checked && <span className="size-2 rounded-full bg-primary" />}
    </span>
  );
}
