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
import { Textarea } from '@/components/ui/textarea';
import { ApiError, errorMessage, type ApiFieldError } from '@/lib/api';
import { fieldMessage, requiredMessage } from '@/lib/form-errors';
import { parseNumberInput } from '@/lib/format';
import { useCreateProduct, useProduct, useUpdateProduct } from '@/lib/queries';
import type { Product } from '@/lib/types';
import { useUiStore } from '@/lib/ui-store';

const FIELDS = ['sku', 'title', 'image', 'price', 'category', 'description'] as const;
type Field = (typeof FIELDS)[number];
const LABELS: Record<Field, string> = {
  sku: 'SKU',
  title: 'Title',
  image: 'Image URL',
  price: 'Price',
  category: 'Category',
  description: 'Description',
};
const REQUIRED: Field[] = ['sku', 'title', 'image', 'price'];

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
            <div
              role="status"
              aria-label="Loading product"
              className="flex h-72 items-center justify-center"
            >
              <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
            </div>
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
    category: product?.category ?? '',
    description: product?.description ?? '',
  });
  const create = useCreateProduct();
  const update = useUpdateProduct();
  const mutation = product ? update : create;

  // Empty required fields are caught here first; format errors come from the API after that.
  const [missing, setMissing] = useState<Partial<Record<Field, boolean>>>({});

  const apiError = mutation.error instanceof ApiError ? mutation.error : null;
  const apiFieldErrors: Partial<Record<Field, ApiFieldError>> = apiError?.fields ?? {};
  const hasFieldError = FIELDS.some((f) => apiFieldErrors[f]);
  const formError = mutation.error && !hasFieldError ? errorMessage(mutation.error) : null;

  function errorText(name: Field): string | null {
    if (missing[name]) return requiredMessage(LABELS[name]);
    const apiFieldError = apiFieldErrors[name];
    return apiFieldError ? fieldMessage(LABELS[name], apiFieldError) : null;
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const empty = REQUIRED.filter((f) => !(f === 'sku' && product) && values[f].trim() === '');
    if (empty.length > 0) {
      setMissing(Object.fromEntries(empty.map((f) => [f, true])));
      mutation.reset();
      return;
    }
    setMissing({});
    const input = {
      sku: product?.sku ?? values.sku.trim(),
      title: values.title.trim(),
      image: values.image.trim(),
      price: parseNumberInput(values.price),
      category: values.category.trim() || null,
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
    const invalid = errorText(name) !== null;
    return {
      id: `product-${name}`,
      name,
      value: values[name],
      'aria-required': REQUIRED.includes(name) || undefined,
      'aria-invalid': invalid || undefined,
      'aria-describedby': invalid ? `product-${name}-error` : undefined,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        setValues((v) => ({ ...v, [name]: e.target.value }));
        setMissing((m) => ({ ...m, [name]: false }));
      },
    };
  }

  function label(name: Field) {
    return (
      <Label htmlFor={`product-${name}`}>
        {LABELS[name]}
        {REQUIRED.includes(name) && <RequiredMark />}
      </Label>
    );
  }

  function errorFor(name: Field) {
    return <FieldError id={`product-${name}-error`} message={errorText(name)} />;
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="space-y-2">
        {label('sku')}
        <Input {...field('sku')} disabled={!!product} autoComplete="off" />
        {errorFor('sku')}
      </div>
      <div className="space-y-2">
        {label('title')}
        <Input {...field('title')} />
        {errorFor('title')}
      </div>
      <div className="space-y-2">
        {label('image')}
        <Input {...field('image')} type="url" placeholder="https://" />
        {errorFor('image')}
      </div>
      <div className="space-y-2">
        {label('price')}
        <Input {...field('price')} type="number" inputMode="decimal" step="0.01" min="0" />
        {errorFor('price')}
      </div>
      <div className="space-y-2">
        {label('category')}
        <Input {...field('category')} placeholder="e.g. kitchen-accessories" />
        {errorFor('category')}
      </div>
      <div className="space-y-2">
        {label('description')}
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
