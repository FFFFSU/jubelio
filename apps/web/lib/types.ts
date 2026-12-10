export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
}

export interface Page<T> {
  data: T[];
  meta: PageMeta;
}

export interface ProductListItem {
  sku: string;
  title: string;
  image: string;
  price: number;
  category: string | null;
  stock: number;
}

export interface Product extends ProductListItem {
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProductInput {
  title: string;
  image: string;
  price: number | undefined;
  category: string | null;
  description: string | null;
}

export interface CategoryCount {
  category: string | null;
  count: number;
}

export interface ImportResult {
  inserted: number;
  skipped: number;
}

export interface AdjustmentListItem {
  id: number;
  sku: string;
  qty: number;
  amount: number;
  created_at: string;
}

export interface Adjustment extends AdjustmentListItem {
  updated_at: string;
}

export interface User {
  id: number;
  email: string;
  name: string;
}
