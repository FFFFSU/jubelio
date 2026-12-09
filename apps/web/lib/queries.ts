import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { api } from './api';
import type {
  Adjustment,
  AdjustmentListItem,
  ImportResult,
  Page,
  Product,
  ProductInput,
  ProductListItem,
} from './types';

export const queryKeys = {
  products: ['products'] as const,
  productList: ['products', 'list'] as const,
  product: (sku: string) => ['products', 'detail', sku] as const,
  productPicker: (q: string, pageIndex: number) => ['products', 'picker', q, pageIndex] as const,
  adjustments: ['adjustments'] as const,
  adjustmentList: (pageIndex: number) => ['adjustments', 'list', pageIndex] as const,
  adjustment: (id: number) => ['adjustments', 'detail', id] as const,
};

export const ADJUSTMENTS_PER_PAGE = 10;
export const PICKER_PER_PAGE = 40;

const PRODUCTS_PER_PAGE = 8;

export function useInfiniteProducts() {
  return useInfiniteQuery({
    queryKey: queryKeys.productList,
    queryFn: ({ pageParam }) =>
      api<Page<ProductListItem>>(`/products?page=${pageParam}&limit=${PRODUCTS_PER_PAGE}`),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.hasMore ? last.meta.page + 1 : undefined),
  });
}

export function useProduct(sku: string | null) {
  return useQuery({
    queryKey: queryKeys.product(sku ?? ''),
    queryFn: () => api<{ data: Product }>(`/products/${encodeURIComponent(sku!)}`),
    select: (res) => res.data,
    enabled: sku !== null,
  });
}

function useInvalidateProducts() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: queryKeys.products });
}

export function useCreateProduct() {
  const invalidate = useInvalidateProducts();
  return useMutation({
    mutationFn: (input: ProductInput & { sku: string }) =>
      api<{ data: Product }>('/products', { method: 'POST', body: input }),
    onSuccess: invalidate,
  });
}

export function useUpdateProduct() {
  const invalidate = useInvalidateProducts();
  return useMutation({
    mutationFn: ({ sku, ...input }: ProductInput & { sku: string }) =>
      api<{ data: Product }>(`/products/${encodeURIComponent(sku)}`, {
        method: 'PUT',
        body: input,
      }),
    onSuccess: invalidate,
  });
}

export function useDeleteProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sku: string) =>
      api<void>(`/products/${encodeURIComponent(sku)}`, { method: 'DELETE' }),
    onSuccess: (_data, sku) => {
      queryClient.removeQueries({ queryKey: queryKeys.product(sku) });
      // The product's adjustments were cascaded away too.
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.products }),
        queryClient.invalidateQueries({ queryKey: queryKeys.adjustments }),
      ]);
    },
  });
}

export function useImportProducts() {
  const invalidate = useInvalidateProducts();
  return useMutation({
    mutationFn: () => api<{ data: ImportResult }>('/products/import', { method: 'POST' }),
    onSuccess: invalidate,
  });
}

export function useProductPicker(q: string, pageIndex: number) {
  return useQuery({
    queryKey: queryKeys.productPicker(q, pageIndex),
    queryFn: () =>
      api<Page<ProductListItem>>(
        `/products?q=${encodeURIComponent(q)}&page=${pageIndex + 1}&limit=${PICKER_PER_PAGE}`,
      ),
    placeholderData: keepPreviousData,
  });
}

export function useAdjustments(pageIndex: number) {
  return useQuery({
    queryKey: queryKeys.adjustmentList(pageIndex),
    queryFn: () =>
      api<Page<AdjustmentListItem>>(
        `/adjustments?page=${pageIndex + 1}&limit=${ADJUSTMENTS_PER_PAGE}`,
      ),
    placeholderData: keepPreviousData,
  });
}

export function useAdjustment(id: number | null) {
  return useQuery({
    queryKey: queryKeys.adjustment(id ?? 0),
    queryFn: () => api<{ data: Adjustment }>(`/adjustments/${id}`),
    select: (res) => res.data,
    enabled: id !== null,
  });
}

// Any adjustment change moves stock, so product queries are stale too.
function useInvalidateAfterAdjustment() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.adjustments }),
      queryClient.invalidateQueries({ queryKey: queryKeys.products }),
    ]);
}

export function useCreateAdjustment() {
  const invalidate = useInvalidateAfterAdjustment();
  return useMutation({
    mutationFn: (input: { sku: string; qty: number | undefined }) =>
      api<{ data: Adjustment }>('/adjustments', { method: 'POST', body: input }),
    onSuccess: invalidate,
  });
}

export function useUpdateAdjustment() {
  const invalidate = useInvalidateAfterAdjustment();
  return useMutation({
    mutationFn: ({ id, qty }: { id: number; qty: number | undefined }) =>
      api<{ data: Adjustment }>(`/adjustments/${id}`, { method: 'PUT', body: { qty } }),
    onSuccess: invalidate,
  });
}

export function useDeleteAdjustment() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateAfterAdjustment();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/adjustments/${id}`, { method: 'DELETE' }),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: queryKeys.adjustment(id) });
      return invalidate();
    },
  });
}
