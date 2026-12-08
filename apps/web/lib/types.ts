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
  description: string | null;
}

export interface ImportResult {
  inserted: number;
  skipped: number;
}
