'use client';

import {
  createColumnHelper,
  rowPaginationFeature,
  tableFeatures,
  useTable,
  type PaginationState,
} from '@tanstack/react-table';
import { PencilIcon, Trash2Icon } from 'lucide-react';
import { useEffect, useMemo } from 'react';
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
import { formatDateTime, formatMoney } from '@/lib/format';
import { ADJUSTMENTS_PER_PAGE, useAdjustments } from '@/lib/queries';
import type { AdjustmentListItem } from '@/lib/types';
import { useUiStore } from '@/lib/ui-store';
import { cn } from '@/lib/utils';

const features = tableFeatures({ rowPaginationFeature });
const helper = createColumnHelper<typeof features, AdjustmentListItem>();
const columns = helper.columns([
  helper.accessor('id', { header: 'ID' }),
  helper.accessor('sku', { header: 'SKU' }),
  helper.accessor('qty', { header: 'Qty', cell: (info) => <QtyCell qty={info.getValue()} /> }),
  helper.accessor('amount', { header: 'Amount', cell: (info) => formatMoney(info.getValue()) }),
  helper.accessor('created_at', {
    header: 'Created at',
    cell: (info) => formatDateTime(info.getValue()),
  }),
  helper.display({
    id: 'actions',
    header: () => <span className="sr-only">Actions</span>,
    cell: (info) => <RowActions id={info.row.original.id} />,
  }),
]);
const RIGHT_ALIGNED = new Set(['qty', 'amount', 'actions']);
const emptyRows: AdjustmentListItem[] = [];

export function AdjustmentsTable() {
  const pageIndex = useUiStore((s) => s.adjustmentsPageIndex);
  const setPageIndex = useUiStore((s) => s.setAdjustmentsPageIndex);
  const query = useAdjustments(pageIndex);
  const total = query.data?.meta.total;

  const pagination = useMemo<PaginationState>(
    () => ({ pageIndex, pageSize: ADJUSTMENTS_PER_PAGE }),
    [pageIndex],
  );
  const table = useTable({
    features,
    columns,
    data: query.data?.data ?? emptyRows,
    rowCount: total ?? 0,
    getRowId: (row) => String(row.id),
    manualPagination: true,
    autoResetPageIndex: false,
    state: { pagination },
    onPaginationChange: (updater) =>
      setPageIndex((typeof updater === 'function' ? updater(pagination) : updater).pageIndex),
  });

  // Deleting the last row of the last page leaves us past the end: step back to the new last page.
  useEffect(() => {
    if (total !== undefined && pageIndex > 0 && pageIndex * ADJUSTMENTS_PER_PAGE >= total) {
      setPageIndex(Math.max(0, Math.ceil(total / ADJUSTMENTS_PER_PAGE) - 1));
    }
  }, [total, pageIndex, setPageIndex]);

  const rows = table.getRowModel().rows;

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
                {group.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    className={cn(RIGHT_ALIGNED.has(header.column.id) && 'text-right')}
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
                <TableCell colSpan={columns.length} className="py-10 text-center">
                  <p className="mb-3 text-destructive">{errorMessage(query.error)}</p>
                  <Button variant="outline" size="sm" onClick={() => query.refetch()}>
                    Try again
                  </Button>
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="py-10 text-center text-muted-foreground"
                >
                  No adjustments yet.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getAllCells().map((cell) => (
                    <TableCell
                      key={cell.id}
                      className={cn(RIGHT_ALIGNED.has(cell.column.id) && 'text-right tabular-nums')}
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
        noun="adjustments"
        canPrevious={table.getCanPreviousPage()}
        canNext={table.getCanNextPage()}
        onPrevious={() => table.previousPage()}
        onNext={() => table.nextPage()}
      />
    </>
  );
}

function QtyCell({ qty }: { qty: number }) {
  const stockIn = qty > 0;
  return (
    <span
      title={stockIn ? 'Stock in' : 'Stock out'}
      className={cn('font-medium', stockIn ? 'text-emerald-600' : 'text-destructive')}
    >
      {stockIn ? `+${qty}` : qty}
    </span>
  );
}

function RowActions({ id }: { id: number }) {
  const setEditingAdjustmentId = useUiStore((s) => s.setEditingAdjustmentId);
  const setDeletingAdjustmentId = useUiStore((s) => s.setDeletingAdjustmentId);
  return (
    <div className="flex justify-end gap-1">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Edit adjustment ${id}`}
        onClick={() => setEditingAdjustmentId(id)}
      >
        <PencilIcon />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Delete adjustment ${id}`}
        onClick={() => setDeletingAdjustmentId(id)}
      >
        <Trash2Icon />
      </Button>
    </div>
  );
}
