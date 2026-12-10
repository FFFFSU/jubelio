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
  CategoryCount,
  ImportResult,
  Page,
  Product,
  ProductInput,
  ProductListItem,
  User,
} from './types';

export type SortOrder = 'asc' | 'desc';
export interface Sort<K extends string> {
  key: K;
  order: SortOrder;
}
// Server-side sorts (see PRODUCT_SORTS / ADJUSTMENT_SORTS in the API). null = newest first.
export type ProductSort = Sort<'created_at' | 'sku' | 'title' | 'price' | 'stock'> | null;
export type AdjustmentSort = Sort<'sku' | 'created_at'> | null;

export interface ProductFilter {
  q: string;
  categories: string[];
  uncategorized: boolean;
  sort?: ProductSort; // part of the filter so it lands in the query keys
}

export const NO_FILTER: ProductFilter = { q: '', categories: [], uncategorized: false };

// Everything lives under 'products', so any product or adjustment change refreshes it all.
export const queryKeys = {
  products: ['products'] as const,
  productList: (filter: ProductFilter) => ['products', 'list', filter] as const,
  productPage: (filter: ProductFilter, pageIndex: number) =>
    ['products', 'page', filter, pageIndex] as const,
  categories: ['products', 'categories'] as const,
  product: (sku: string) => ['products', 'detail', sku] as const,
  adjustments: ['adjustments'] as const,
  adjustmentList: (pageIndex: number, sort: AdjustmentSort) =>
    ['adjustments', 'list', pageIndex, sort] as const,
  adjustment: (id: number) => ['adjustments', 'detail', id] as const,
  me: ['me'] as const,
};

export const ADJUSTMENTS_PER_PAGE = 10;
export const PRODUCT_TABLE_PER_PAGE = 40;

const PRODUCTS_PER_PAGE = 8;

function sortParams(params: URLSearchParams, sort: Sort<string> | null | undefined) {
  if (!sort) return;
  params.set('sort', sort.key);
  params.set('order', sort.order);
}

function productsUrl(
  { q, categories, uncategorized, sort }: ProductFilter,
  page: number,
  limit: number,
) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  sortParams(params, sort);
  if (q) params.set('q', q);
  for (const category of categories) params.append('category', category);
  if (uncategorized) params.set('uncategorized', 'true');
  return `/products?${params}`;
}

export function useInfiniteProducts(filter: ProductFilter) {
  return useInfiniteQuery({
    queryKey: queryKeys.productList(filter),
    queryFn: ({ pageParam }) =>
      api<Page<ProductListItem>>(productsUrl(filter, pageParam, PRODUCTS_PER_PAGE)),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.hasMore ? last.meta.page + 1 : undefined),
    placeholderData: keepPreviousData,
  });
}

export function useProductsPage(filter: ProductFilter, pageIndex: number) {
  return useQuery({
    queryKey: queryKeys.productPage(filter, pageIndex),
    queryFn: () =>
      api<Page<ProductListItem>>(productsUrl(filter, pageIndex + 1, PRODUCT_TABLE_PER_PAGE)),
    placeholderData: keepPreviousData,
  });
}

export function useCategories() {
  return useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => api<{ data: CategoryCount[] }>('/categories'),
    select: (res) => res.data,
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

export function useAdjustments(pageIndex: number, sort: AdjustmentSort) {
  const params = new URLSearchParams({
    page: String(pageIndex + 1),
    limit: String(ADJUSTMENTS_PER_PAGE),
  });
  sortParams(params, sort);
  return useQuery({
    queryKey: queryKeys.adjustmentList(pageIndex, sort),
    queryFn: () => api<Page<AdjustmentListItem>>(`/adjustments?${params}`),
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

export function useMe() {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: () => api<{ data: User }>('/auth/me'),
    select: (res) => res.data,
    staleTime: Infinity,
  });
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { email: string; password: string }) =>
      api<{ data: User }>('/auth/login', { method: 'POST', body: input }),
    onSuccess: (res) => queryClient.setQueryData(queryKeys.me, res),
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>('/auth/logout', { method: 'POST' }),
    // Drop every cached query so the next user starts clean.
    onSuccess: () => queryClient.clear(),
  });
}
