'use client';

import { DownloadIcon, Loader2Icon, PlusIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api';
import { useImportProducts } from '@/lib/queries';
import { useUiStore } from '@/lib/ui-store';
import { DeleteProductDialog } from './delete-product-dialog';
import { ProductDetailDialog } from './product-detail-dialog';
import { ProductFormDialog } from './product-form-dialog';
import { ProductGrid } from './product-grid';

export function ProductsPage() {
  const setProductForm = useUiStore((s) => s.setProductForm);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Products</h1>
        <div className="flex gap-2">
          <ImportButton />
          <Button onClick={() => setProductForm({ mode: 'create' })}>
            <PlusIcon />
            Add product
          </Button>
        </div>
      </div>
      <ProductGrid />
      <ProductDetailDialog />
      <ProductFormDialog />
      <DeleteProductDialog />
    </>
  );
}

function ImportButton() {
  const importProducts = useImportProducts();
  const running = importProducts.isPending;

  return (
    <Button
      variant="outline"
      disabled={running}
      onClick={() =>
        importProducts.mutate(undefined, {
          onSuccess: ({ data }) =>
            toast.success(`Import finished: ${data.inserted} inserted, ${data.skipped} skipped`),
          onError: (err) => toast.error(errorMessage(err)),
        })
      }
    >
      {running ? <Loader2Icon className="animate-spin" /> : <DownloadIcon />}
      {running ? 'Importing…' : 'Import'}
    </Button>
  );
}
