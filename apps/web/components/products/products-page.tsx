'use client';

import {
  ArrowUpDownIcon,
  DownloadIcon,
  LayoutGridIcon,
  ListFilterIcon,
  Loader2Icon,
  PlusIcon,
  TableIcon,
} from 'lucide-react';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/page-header';
import { SearchField } from '@/components/search-field';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { errorMessage } from '@/lib/api';
import { FILL_VIEWPORT } from '@/lib/layout';
import {
  PRODUCT_TABLE_PER_PAGE,
  useImportProducts,
  useProductsPage,
  type ProductFilter,
  type ProductSort,
} from '@/lib/queries';
import { useUiStore, useUiStoreHydrated, type ProductView } from '@/lib/ui-store';
import { cn } from '@/lib/utils';
import { CategoryFilter } from './category-filter';
import { DeleteProductDialog } from './delete-product-dialog';
import { ProductDetailDialog } from './product-detail-dialog';
import { ProductFormDialog } from './product-form-dialog';
import { ProductGrid } from './product-grid';
import { ProductsEmpty } from './products-empty';
import { ProductsTable } from './products-table';

export function ProductsPage() {
  const setProductForm = useUiStore((s) => s.setProductForm);
  const view = useUiStore((s) => s.productView);
  const hydrated = useUiStoreHydrated();

  return (
    <div className={cn('flex flex-col', view === 'table' && FILL_VIEWPORT)}>
      <PageHeader title="Products">
        <ImportButton />
        <Button onClick={() => setProductForm({ mode: 'create' })}>
          <PlusIcon />
          Add product
        </Button>
      </PageHeader>
      {/* Until the saved view is known, render no body: each view then shows its own loading state
          (grid: card skeletons and the category panel; table: skeleton rows). */}
      {hydrated && <ProductsBody view={view} />}
      <ProductDetailDialog />
      <ProductFormDialog />
      <DeleteProductDialog />
    </div>
  );
}

// Mounted after hydration, so the search debounce starts from the restored search, not ''.
function ProductsBody({ view }: { view: ProductView }) {
  const setView = useUiStore((s) => s.setProductView);
  const search = useUiStore((s) => s.productSearch);
  const categories = useUiStore((s) => s.productCategories);
  const uncategorized = useUiStore((s) => s.productUncategorized);
  const q = useDebouncedValue(search.trim(), 300);
  const sort = useUiStore((s) => s.productSort);
  const filter: ProductFilter = { q, categories, uncategorized, sort };
  const filtered = q !== '' || categories.length > 0 || uncategorized;

  return (
    <div className="flex min-h-0 flex-1 gap-6">
      {/* Grid view on wide screens: search and categories in a side panel. Grid view scrolls the
            page, so the panel sticks below the page header (min-h-16 + mb-6). */}
      {view === 'grid' && (
        <aside className="hidden w-64 shrink-0 flex-col gap-4 self-start lg:sticky lg:top-22 lg:flex lg:max-h-[calc(100dvh-7rem)]">
          <SearchInput />
          <CategoryFilter />
        </aside>
      )}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="mb-4 flex items-center gap-2">
          {/* Everywhere else (narrow screens, and the table view): search + a Filters popover. */}
          <div className={cn('flex flex-1 gap-2', view === 'grid' && 'lg:hidden')}>
            <SearchInput className="flex-1 sm:max-w-sm" />
            <FilterButton />
          </div>
          <div className="ml-auto flex gap-2">
            {/* The table sorts from its headers; the grid has no headers, so it gets this menu. */}
            {view === 'grid' && <SortMenu />}
            <ToggleGroup
              variant="outline"
              aria-label="View"
              value={[view]}
              // Pressing the active item would deselect it; keep one view selected.
              onValueChange={([next]) => next && setView(next as ProductView)}
            >
              <ToggleGroupItem value="grid" aria-label="Grid view">
                <LayoutGridIcon />
              </ToggleGroupItem>
              <ToggleGroupItem value="table" aria-label="Table view">
                <TableIcon />
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        </div>
        {view === 'grid' ? (
          <ProductGrid filter={filter} filtered={filtered} />
        ) : (
          <ProductTableView filter={filter} filtered={filtered} />
        )}
      </div>
    </div>
  );
}

function SearchInput({ className }: { className?: string }) {
  const search = useUiStore((s) => s.productSearch);
  const setSearch = useUiStore((s) => s.setProductSearch);
  return (
    <SearchField
      className={className}
      aria-label="Search products by SKU or title"
      placeholder="Search SKU or title…"
      value={search}
      onValueChange={setSearch}
    />
  );
}

function FilterButton() {
  const count = useUiStore((s) => s.productCategories.length + (s.productUncategorized ? 1 : 0));
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" />}>
        <ListFilterIcon />
        Categories
        {count > 0 && (
          <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums">
            {count}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-[min(28rem,var(--available-height))] p-0">
        <CategoryFilter className="border-0" />
      </PopoverContent>
    </Popover>
  );
}

const SORT_OPTIONS: { label: string; sort: ProductSort }[] = [
  { label: 'Newest first', sort: null },
  { label: 'Title: A to Z', sort: { key: 'title', order: 'asc' } },
  { label: 'Title: Z to A', sort: { key: 'title', order: 'desc' } },
  { label: 'SKU: A to Z', sort: { key: 'sku', order: 'asc' } },
  { label: 'SKU: Z to A', sort: { key: 'sku', order: 'desc' } },
  { label: 'Price: low to high', sort: { key: 'price', order: 'asc' } },
  { label: 'Price: high to low', sort: { key: 'price', order: 'desc' } },
  { label: 'Stock: low to high', sort: { key: 'stock', order: 'asc' } },
  { label: 'Stock: high to low', sort: { key: 'stock', order: 'desc' } },
];
const sortValue = (sort: ProductSort) => (sort ? `${sort.key}:${sort.order}` : 'newest');

// The same sort as the table's headers (one value in the store), so grid and table agree.
function SortMenu() {
  const sort = useUiStore((s) => s.productSort);
  const setSort = useUiStore((s) => s.setProductSort);
  const current =
    SORT_OPTIONS.find((o) => sortValue(o.sort) === sortValue(sort)) ?? SORT_OPTIONS[0];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" />}>
        <ArrowUpDownIcon />
        <span className="hidden sm:inline">{current.label}</span>
        <span className="sr-only sm:hidden">Sort: {current.label}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Sort by</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={sortValue(sort)}
            onValueChange={(value) =>
              setSort(SORT_OPTIONS.find((o) => sortValue(o.sort) === value)?.sort ?? null)
            }
          >
            {SORT_OPTIONS.map((option) => (
              <DropdownMenuRadioItem key={sortValue(option.sort)} value={sortValue(option.sort)}>
                {option.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ProductTableView({ filter, filtered }: { filter: ProductFilter; filtered: boolean }) {
  const pageIndex = useUiStore((s) => s.productsTablePageIndex);
  const setPageIndex = useUiStore((s) => s.setProductsTablePageIndex);
  const setSelectedSku = useUiStore((s) => s.setSelectedSku);
  const setSort = useUiStore((s) => s.setProductSort);
  const query = useProductsPage(filter, pageIndex);
  const total = query.data?.meta.total;

  // Deleting the last product of the last page leaves us past the end: step back to the new last page.
  useEffect(() => {
    if (total !== undefined && pageIndex > 0 && pageIndex * PRODUCT_TABLE_PER_PAGE >= total) {
      setPageIndex(Math.max(0, Math.ceil(total / PRODUCT_TABLE_PER_PAGE) - 1));
    }
  }, [total, pageIndex, setPageIndex]);

  return (
    <ProductsTable
      query={query}
      columns={['sku', 'title', 'category', 'price', 'stock']}
      pageIndex={pageIndex}
      onPageChange={setPageIndex}
      onRowClick={(product) => setSelectedSku(product.sku)}
      sort={filter.sort}
      onSortChange={setSort}
      rowLabel={(product) => `Open ${product.sku}`}
      empty={<ProductsEmpty filtered={filtered} />}
    />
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
