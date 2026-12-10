'use client';

import { Loader2Icon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { FieldError, RequiredMark } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError, errorMessage } from '@/lib/api';
import { fieldMessage, requiredMessage } from '@/lib/form-errors';
import { parseNumberInput } from '@/lib/format';
import { useAdjustment, useUpdateAdjustment } from '@/lib/queries';
import type { Adjustment } from '@/lib/types';
import { useUiStore } from '@/lib/ui-store';

export function EditAdjustmentDialog() {
  const id = useUiStore((s) => s.editingAdjustmentId);
  const setEditingAdjustmentId = useUiStore((s) => s.setEditingAdjustmentId);
  const adjustment = useAdjustment(id);
  const close = () => setEditingAdjustmentId(null);

  return (
    <Dialog open={id !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit adjustment {id}</DialogTitle>
          <DialogDescription>
            {adjustment.data
              ? `SKU ${adjustment.data.sku}. The amount is recalculated at the product's current price.`
              : ' '}
          </DialogDescription>
        </DialogHeader>
        {adjustment.data ? (
          <EditForm key={adjustment.data.id} adjustment={adjustment.data} onDone={close} />
        ) : adjustment.isError ? (
          <p className="text-sm text-destructive">{errorMessage(adjustment.error)}</p>
        ) : (
          <div
            role="status"
            aria-label="Loading adjustment"
            className="flex h-24 items-center justify-center"
          >
            <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function EditForm({ adjustment, onDone }: { adjustment: Adjustment; onDone: () => void }) {
  const [qty, setQty] = useState(String(adjustment.qty));
  const [missingQty, setMissingQty] = useState(false);
  const update = useUpdateAdjustment();
  const fields = update.error instanceof ApiError ? update.error.fields : {};
  const qtyError = missingQty
    ? requiredMessage('Quantity')
    : fields.qty && fieldMessage('Quantity', fields.qty);
  const formError = update.error && !fields.qty ? errorMessage(update.error) : null;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (qty.trim() === '') {
      setMissingQty(true);
      update.reset();
      return;
    }
    update.mutate(
      { id: adjustment.id, qty: parseNumberInput(qty) },
      {
        onSuccess: () => {
          toast.success(`Adjustment ${adjustment.id} updated`);
          onDone();
        },
      },
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="edit-adjustment-qty">
          Quantity
          <RequiredMark />
        </Label>
        <Input
          id="edit-adjustment-qty"
          type="number"
          step="1"
          inputMode="numeric"
          value={qty}
          onChange={(e) => {
            setQty(e.target.value);
            setMissingQty(false);
          }}
          aria-required
          aria-invalid={qtyError ? true : undefined}
          aria-describedby={qtyError ? 'edit-adjustment-qty-error' : undefined}
        />
        <FieldError id="edit-adjustment-qty-error" message={qtyError} />
      </div>
      {formError && (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      )}
      <DialogFooter>
        <Button type="submit" disabled={update.isPending}>
          {update.isPending ? 'Saving…' : 'Save'}
        </Button>
      </DialogFooter>
    </form>
  );
}
