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
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { ApiError, errorMessage } from '@/lib/api';
import { useCreateProduct, useProduct, useUpdateProduct } from '@/lib/queries';
import type { Product } from '@/lib/types';
import { useUiStore } from '@/lib/ui-store';

const FIELDS = ['sku', 'title', 'image', 'price', 'description'] as const;
type Field = (typeof FIELDS)[number];

export function ProductFormDialog() {
  const { productForm, setProductForm } = useUiStore();
  const editSku = productForm?.mode === 'edit' ? productForm.sku : null;
  const existing = useProduct(editSku);
  const close = () => setProductForm(null);

  return (
    <Dialog open={productForm !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editSku ? 'Edit product' : 'Add product'}</DialogTitle>
          <DialogDescription>
            {editSku ? 'The SKU cannot be changed.' : 'The SKU cannot be changed after creation.'}
          </DialogDescription>
        </DialogHeader>
        {productForm?.mode === 'create' && <ProductForm key="create" onDone={close} />}
        {editSku &&
          (existing.data ? (
            <ProductForm key={editSku} product={existing.data} onDone={close} />
          ) : existing.isError ? (
            <p className="text-sm text-destructive">{errorMessage(existing.error)}</p>
          ) : (
            <Skeleton className="h-72 w-full" />
          ))}
      </DialogContent>
    </Dialog>
  );
}

function ProductForm({ product, onDone }: { product?: Product; onDone: () => void }) {
  const [values, setValues] = useState({
    sku: product?.sku ?? '',
    title: product?.title ?? '',
    image: product?.image ?? '',
    price: product ? String(product.price) : '',
    description: product?.description ?? '',
  });
  const create = useCreateProduct();
  const update = useUpdateProduct();
  const mutation = product ? update : create;

  const apiError = mutation.error instanceof ApiError ? mutation.error : null;
  const fieldErrors: Partial<Record<Field, string>> = apiError?.fields ?? {};
  const hasFieldError = FIELDS.some((f) => fieldErrors[f]);
  const formError = mutation.error && !hasFieldError ? errorMessage(mutation.error) : null;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const price = values.price.trim();
    const input = {
      sku: product?.sku ?? values.sku.trim(),
      title: values.title.trim(),
      image: values.image.trim(),
      // Left for the API to validate: empty → "is required", garbage → "must be number".
      price: price === '' ? undefined : Number(price),
      description: values.description.trim() || null,
    };
    mutation.mutate(input, {
      onSuccess: () => {
        toast.success(product ? 'Product updated' : 'Product created');
        onDone();
      },
    });
  }

  function field(name: Field) {
    return {
      id: `product-${name}`,
      name,
      value: values[name],
      'aria-invalid': fieldErrors[name] ? true : undefined,
      'aria-describedby': fieldErrors[name] ? `product-${name}-error` : undefined,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setValues((v) => ({ ...v, [name]: e.target.value })),
    };
  }

  function errorFor(name: Field) {
    return fieldErrors[name] ? (
      <p id={`product-${name}-error`} className="text-sm text-destructive">
        {name} {fieldErrors[name]}
      </p>
    ) : null;
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="product-sku">SKU</Label>
        <Input {...field('sku')} disabled={!!product} autoComplete="off" />
        {errorFor('sku')}
      </div>
      <div className="space-y-2">
        <Label htmlFor="product-title">Title</Label>
        <Input {...field('title')} />
        {errorFor('title')}
      </div>
      <div className="space-y-2">
        <Label htmlFor="product-image">Image URL</Label>
        <Input {...field('image')} type="url" placeholder="https://" />
        {errorFor('image')}
      </div>
      <div className="space-y-2">
        <Label htmlFor="product-price">Price</Label>
        <Input {...field('price')} type="number" inputMode="decimal" step="0.01" min="0" />
        {errorFor('price')}
      </div>
      <div className="space-y-2">
        <Label htmlFor="product-description">Description (optional)</Label>
        <Textarea {...field('description')} rows={3} />
        {errorFor('description')}
      </div>
      {formError && (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      )}
      <DialogFooter>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving…' : product ? 'Save changes' : 'Create product'}
        </Button>
      </DialogFooter>
    </form>
  );
}
