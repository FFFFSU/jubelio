'use client';

import { Loader2Icon, PencilIcon, Trash2Icon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { errorMessage } from '@/lib/api';
import { formatDateTime, formatMoney } from '@/lib/format';
import { useAdjustment } from '@/lib/queries';
import { useUiStore } from '@/lib/ui-store';
import { QtyCell } from './adjustments-table';

// Opened by clicking a row; Edit and Delete hand over to their own dialogs, like products.
export function AdjustmentDetailDialog() {
  const id = useUiStore((s) => s.selectedAdjustmentId);
  const setSelectedAdjustmentId = useUiStore((s) => s.setSelectedAdjustmentId);
  const setEditingAdjustmentId = useUiStore((s) => s.setEditingAdjustmentId);
  const setDeletingAdjustmentId = useUiStore((s) => s.setDeletingAdjustmentId);
  const { data: adjustment, isError, error } = useAdjustment(id);

  function switchTo(action: () => void) {
    setSelectedAdjustmentId(null);
    action();
  }

  return (
    <Dialog open={id !== null} onOpenChange={(open) => !open && setSelectedAdjustmentId(null)}>
      <DialogContent className="sm:max-w-md">
        {adjustment ? (
          <>
            <DialogHeader>
              <DialogTitle>Adjustment {adjustment.id}</DialogTitle>
              <DialogDescription>SKU {adjustment.sku}</DialogDescription>
            </DialogHeader>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">Quantity</dt>
              <dd className="tabular-nums">
                <QtyCell qty={adjustment.qty} />
              </dd>
              <dt className="text-muted-foreground">Amount</dt>
              <dd className="font-semibold tabular-nums">{formatMoney(adjustment.amount)}</dd>
              <dt className="text-muted-foreground">Created</dt>
              <dd>{formatDateTime(adjustment.created_at)}</dd>
              <dt className="text-muted-foreground">Updated</dt>
              <dd>{formatDateTime(adjustment.updated_at)}</dd>
            </dl>
            <DialogFooter>
              <Button onClick={() => switchTo(() => setEditingAdjustmentId(adjustment.id))}>
                <PencilIcon />
                Edit
              </Button>
              <Button
                variant="destructive"
                onClick={() => switchTo(() => setDeletingAdjustmentId(adjustment.id))}
              >
                <Trash2Icon />
                Delete
              </Button>
            </DialogFooter>
          </>
        ) : isError ? (
          <DialogHeader>
            <DialogTitle>Adjustment unavailable</DialogTitle>
            <DialogDescription>{errorMessage(error)}</DialogDescription>
          </DialogHeader>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Loading…</DialogTitle>
            </DialogHeader>
            <div
              role="status"
              aria-label="Loading adjustment"
              className="flex h-24 items-center justify-center"
            >
              <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
