import { create } from 'zustand';

// UI state only. Server data lives in TanStack Query, never here (ids/SKUs point into it).
export type ProductFormState = { mode: 'create' } | { mode: 'edit'; sku: string };

interface UiState {
  // products page
  selectedSku: string | null;
  productForm: ProductFormState | null;
  deletingSku: string | null;
  setSelectedSku: (sku: string | null) => void;
  setProductForm: (form: ProductFormState | null) => void;
  setDeletingSku: (sku: string | null) => void;

  // adjustments page
  adjustmentsPageIndex: number;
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

export const useUiStore = create<UiState>()((set) => ({
  selectedSku: null,
  productForm: null,
  deletingSku: null,
  setSelectedSku: (selectedSku) => set({ selectedSku }),
  setProductForm: (productForm) => set({ productForm }),
  setDeletingSku: (deletingSku) => set({ deletingSku }),

  adjustmentsPageIndex: 0,
  adjustmentFormOpen: false,
  productPickerOpen: false,
  editingAdjustmentId: null,
  deletingAdjustmentId: null,
  setAdjustmentsPageIndex: (adjustmentsPageIndex) => set({ adjustmentsPageIndex }),
  setAdjustmentFormOpen: (adjustmentFormOpen) => set({ adjustmentFormOpen }),
  setProductPickerOpen: (productPickerOpen) => set({ productPickerOpen }),
  setEditingAdjustmentId: (editingAdjustmentId) => set({ editingAdjustmentId }),
  setDeletingAdjustmentId: (deletingAdjustmentId) => set({ deletingAdjustmentId }),
}));
