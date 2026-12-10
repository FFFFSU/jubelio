import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AdjustmentSort, ProductSort } from './queries';

// UI state only. Server data lives in TanStack Query, never here (ids/SKUs point into it).
export type ProductFormState = { mode: 'create' } | { mode: 'edit'; sku: string };
export type ProductView = 'grid' | 'table';

interface UiState {
  // products page
  selectedSku: string | null;
  productForm: ProductFormState | null;
  deletingSku: string | null;
  setSelectedSku: (sku: string | null) => void;
  setProductForm: (form: ProductFormState | null) => void;
  setDeletingSku: (sku: string | null) => void;
  productView: ProductView;
  productSearch: string;
  productCategories: string[];
  productUncategorized: boolean;
  productsTablePageIndex: number;
  productSort: ProductSort;
  setProductSort: (sort: ProductSort) => void;
  setProductView: (view: ProductView) => void;
  setProductSearch: (search: string) => void;
  toggleProductCategory: (category: string) => void;
  setProductUncategorized: (uncategorized: boolean) => void;
  clearProductFilters: () => void;
  setProductsTablePageIndex: (pageIndex: number) => void;

  // adjustments page
  adjustmentsPageIndex: number;
  adjustmentsSort: AdjustmentSort;
  setAdjustmentsSort: (sort: AdjustmentSort) => void;
  selectedAdjustmentId: number | null;
  setSelectedAdjustmentId: (id: number | null) => void;
  adjustmentFormOpen: boolean;
  productPickerOpen: boolean;
  editingAdjustmentId: number | null;
  deletingAdjustmentId: number | null;
  setAdjustmentsPageIndex: (pageIndex: number) => void;
  setAdjustmentFormOpen: (open: boolean) => void;
  setProductPickerOpen: (open: boolean) => void;
  setEditingAdjustmentId: (id: number | null) => void;
  setDeletingAdjustmentId: (id: number | null) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      selectedSku: null,
      productForm: null,
      deletingSku: null,
      setSelectedSku: (selectedSku) => set({ selectedSku }),
      setProductForm: (productForm) => set({ productForm }),
      setDeletingSku: (deletingSku) => set({ deletingSku }),
      productView: 'grid',
      productSearch: '',
      productCategories: [],
      productUncategorized: false,
      productsTablePageIndex: 0,
      setProductView: (productView) => set({ productView }),
      // Changing what is listed sends the table back to its first page.
      setProductSearch: (productSearch) => set({ productSearch, productsTablePageIndex: 0 }),
      toggleProductCategory: (category) =>
        set((s) => ({
          productCategories: s.productCategories.includes(category)
            ? s.productCategories.filter((c) => c !== category)
            : [...s.productCategories, category],
          productsTablePageIndex: 0,
        })),
      setProductUncategorized: (productUncategorized) =>
        set({ productUncategorized, productsTablePageIndex: 0 }),
      clearProductFilters: () =>
        set({ productCategories: [], productUncategorized: false, productsTablePageIndex: 0 }),
      setProductsTablePageIndex: (productsTablePageIndex) => set({ productsTablePageIndex }),
      productSort: null,
      setProductSort: (productSort) => set({ productSort, productsTablePageIndex: 0 }),

      adjustmentsPageIndex: 0,
      adjustmentsSort: null,
      setAdjustmentsSort: (adjustmentsSort) => set({ adjustmentsSort, adjustmentsPageIndex: 0 }),
      selectedAdjustmentId: null,
      setSelectedAdjustmentId: (selectedAdjustmentId) => set({ selectedAdjustmentId }),
      adjustmentFormOpen: false,
      productPickerOpen: false,
      editingAdjustmentId: null,
      deletingAdjustmentId: null,
      setAdjustmentsPageIndex: (adjustmentsPageIndex) => set({ adjustmentsPageIndex }),
      setAdjustmentFormOpen: (adjustmentFormOpen) => set({ adjustmentFormOpen }),
      setProductPickerOpen: (productPickerOpen) => set({ productPickerOpen }),
      setEditingAdjustmentId: (editingAdjustmentId) => set({ editingAdjustmentId }),
      setDeletingAdjustmentId: (deletingAdjustmentId) => set({ deletingAdjustmentId }),
    }),
    {
      // The products view, search, filters and sort survive a refresh (localStorage). Nothing else does.
      name: 'inventory-ui',
      version: 1,
      partialize: (s) => ({
        productView: s.productView,
        productSearch: s.productSearch,
        productCategories: s.productCategories,
        productUncategorized: s.productUncategorized,
        productSort: s.productSort,
      }),
      // The server renders the defaults; Providers rehydrates after mount to avoid a hydration mismatch.
      skipHydration: true,
    },
  ),
);

// False on the server and until Providers has restored the persisted state, so views that depend
// on it (grid vs table) don't render the defaults first and then jump.
export function useUiStoreHydrated(): boolean {
  return useSyncExternalStore(
    (onChange) => useUiStore.persist.onFinishHydration(onChange),
    () => useUiStore.persist.hasHydrated(),
    () => false,
  );
}
