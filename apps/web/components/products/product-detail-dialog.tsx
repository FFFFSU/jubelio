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
import { formatCategory, formatDateTime, formatMoney } from '@/lib/format';
import { useProduct } from '@/lib/queries';
import { useUiStore } from '@/lib/ui-store';
import { ProductImage } from './product-image';

export function ProductDetailDialog() {
  const { selectedSku, setSelectedSku, setProductForm, setDeletingSku } = useUiStore();
  const { data: product, isError, error } = useProduct(selectedSku);

  function switchTo(action: () => void) {
    setSelectedSku(null);
    action();
  }

  return (
    <Dialog open={selectedSku !== null} onOpenChange={(open) => !open && setSelectedSku(null)}>
      <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-3xl">
        {product ? (
          <>
            <DialogHeader>
              <DialogTitle>{product.title}</DialogTitle>
              <DialogDescription>SKU {product.sku}</DialogDescription>
            </DialogHeader>
            {/* Header and footer stay put; a long description scrolls in here. */}
            <div className="-mx-4 grid min-h-0 gap-6 overflow-y-auto px-4 sm:grid-cols-2">
              <ProductImage
                key={product.image}
                src={product.image}
                alt={product.title}
                className="rounded-lg"
              />
              <div className="space-y-4">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <dt className="text-muted-foreground">Price</dt>
                  <dd className="font-semibold">{formatMoney(product.price)}</dd>
                  <dt className="text-muted-foreground">Category</dt>
                  <dd>
                    {product.category ? (
                      formatCategory(product.category)
                    ) : (
                      <span className="text-muted-foreground">Uncategorized</span>
                    )}
                  </dd>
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
            <div
              role="status"
              aria-label="Loading product"
              className="flex h-64 items-center justify-center"
            >
              <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
