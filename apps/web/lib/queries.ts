import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import type { ImportResult, Page, Product, ProductInput, ProductListItem } from './types';

export const queryKeys = {
  products: ['products'] as const,
  productList: ['products', 'list'] as const,
  product: (sku: string) => ['products', 'detail', sku] as const,
  adjustments: ['adjustments'] as const,
};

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
