'use client';

import { PencilIcon, Trash2Icon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { errorMessage } from '@/lib/api';
import { formatDateTime, formatMoney } from '@/lib/format';
import { useProduct } from '@/lib/queries';
import { useUiStore } from '@/lib/ui-store';

export function ProductDetailDialog() {
  const { selectedSku, setSelectedSku, setProductForm, setDeletingSku } = useUiStore();
  const { data: product, isError, error } = useProduct(selectedSku);

  function switchTo(action: () => void) {
    setSelectedSku(null);
    action();
  }

  return (
    <Dialog open={selectedSku !== null} onOpenChange={(open) => !open && setSelectedSku(null)}>
      <DialogContent className="sm:max-w-2xl">
        {product ? (
          <>
            <DialogHeader>
              <DialogTitle>{product.title}</DialogTitle>
              <DialogDescription>SKU {product.sku}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-6 sm:grid-cols-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- user-entered URLs can be on any host */}
              <img
                src={product.image}
                alt={product.title}
                className="aspect-square w-full rounded-lg bg-muted object-cover"
              />
              <div className="space-y-4">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <dt className="text-muted-foreground">Price</dt>
                  <dd className="font-semibold">{formatMoney(product.price)}</dd>
                  <dt className="text-muted-foreground">Stock</dt>
                  <dd className="font-semibold">{product.stock}</dd>
                  <dt className="text-muted-foreground">Created</dt>
                  <dd>{formatDateTime(product.created_at)}</dd>
                  <dt className="text-muted-foreground">Updated</dt>
                  <dd>{formatDateTime(product.updated_at)}</dd>
                </dl>
                <p className="text-sm whitespace-pre-line">
                  {product.description || (
                    <span className="text-muted-foreground">No description.</span>
                  )}
                </p>
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => switchTo(() => setProductForm({ mode: 'edit', sku: product.sku }))}
              >
                <PencilIcon />
                Edit
              </Button>
              <Button
                variant="destructive"
                onClick={() => switchTo(() => setDeletingSku(product.sku))}
              >
                <Trash2Icon />
                Delete
              </Button>
            </DialogFooter>
          </>
        ) : isError ? (
          <DialogHeader>
            <DialogTitle>Product unavailable</DialogTitle>
            <DialogDescription>{errorMessage(error)}</DialogDescription>
          </DialogHeader>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Loading…</DialogTitle>
            </DialogHeader>
            <Skeleton className="h-64 w-full" />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
