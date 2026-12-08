import { create } from 'zustand';

// UI state only. Server data lives in TanStack Query, never here.
export type ProductFormState = { mode: 'create' } | { mode: 'edit'; sku: string };

interface UiState {
  selectedSku: string | null;
  productForm: ProductFormState | null;
  deletingSku: string | null;
  setSelectedSku: (sku: string | null) => void;
  setProductForm: (form: ProductFormState | null) => void;
  setDeletingSku: (sku: string | null) => void;
}

export const useUiStore = create<UiState>()((set) => ({
  selectedSku: null,
  productForm: null,
  deletingSku: null,
  setSelectedSku: (selectedSku) => set({ selectedSku }),
  setProductForm: (productForm) => set({ productForm }),
  setDeletingSku: (deletingSku) => set({ deletingSku }),
}));
