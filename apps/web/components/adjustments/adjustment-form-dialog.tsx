'use client';

import { useState } from 'react';
import { toast } from 'sonner';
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
import { parseNumberInput } from '@/lib/format';
import { useCreateAdjustment } from '@/lib/queries';
import type { ProductListItem } from '@/lib/types';
import { useUiStore } from '@/lib/ui-store';
import { ProductPickerDialog } from './product-picker-dialog';

export function AdjustmentFormDialog() {
  const open = useUiStore((s) => s.adjustmentFormOpen);
  const setOpen = useUiStore((s) => s.setAdjustmentFormOpen);
  const close = () => setOpen(false);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add adjustment</DialogTitle>
          <DialogDescription>
            A positive quantity adds stock, a negative one removes it.
          </DialogDescription>
        </DialogHeader>
        {open && <AdjustmentForm onDone={close} />}
      </DialogContent>
    </Dialog>
  );
}

function AdjustmentForm({ onDone }: { onDone: () => void }) {
  const [product, setProduct] = useState<Pick<ProductListItem, 'sku' | 'title'> | null>(null);
  const [qty, setQty] = useState('');
  const [missingProduct, setMissingProduct] = useState(false);
  const setProductPickerOpen = useUiStore((s) => s.setProductPickerOpen);
  const create = useCreateAdjustment();

  const fields = create.error instanceof ApiError ? create.error.fields : {};
  const skuError = missingProduct ? 'Choose a product' : fields.sku && `sku ${fields.sku}`;
  const qtyError = fields.qty && `qty ${fields.qty}`;
  const formError = create.error && !fields.sku && !fields.qty ? errorMessage(create.error) : null;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!product) {
      setMissingProduct(true);
      return;
    }
    create.mutate(
      { sku: product.sku, qty: parseNumberInput(qty) },
      {
        onSuccess: ({ data }) => {
          toast.success(`Adjusted ${data.sku} by ${data.qty > 0 ? '+' : ''}${data.qty}`);
          onDone();
        },
      },
    );
  }

  return (
    <>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-2">
          <Label id="adjustment-product-label">Product</Label>
          <div className="flex items-center gap-2">
            <div
              aria-labelledby="adjustment-product-label"
              className="min-w-0 flex-1 truncate rounded-lg border px-3 py-1.5 text-sm"
            >
              {product ? (
                <>
                  <span className="font-medium">{product.sku}</span>
                  <span className="text-muted-foreground"> · {product.title}</span>
                </>
              ) : (
                <span className="text-muted-foreground">No product chosen</span>
              )}
            </div>
            <Button type="button" variant="outline" onClick={() => setProductPickerOpen(true)}>
              {product ? 'Change' : 'Choose'}
            </Button>
          </div>
          {skuError && <p className="text-sm text-destructive">{skuError}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="adjustment-qty">Quantity</Label>
          <Input
            id="adjustment-qty"
            type="number"
            step="1"
            inputMode="numeric"
            placeholder="e.g. 10 or -3"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            aria-invalid={qtyError ? true : undefined}
            aria-describedby={qtyError ? 'adjustment-qty-error' : undefined}
          />
          {qtyError && (
            <p id="adjustment-qty-error" className="text-sm text-destructive">
              {qtyError}
            </p>
          )}
        </div>
        {formError && (
          <p role="alert" className="text-sm text-destructive">
            {formError}
          </p>
        )}
        <DialogFooter>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? 'Saving…' : 'Add adjustment'}
          </Button>
        </DialogFooter>
      </form>
      <ProductPickerDialog
        onSelect={(picked) => {
          setProduct({ sku: picked.sku, title: picked.title });
          setMissingProduct(false);
        }}
      />
    </>
  );
}
