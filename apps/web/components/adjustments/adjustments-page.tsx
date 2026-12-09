'use client';

import { PlusIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUiStore } from '@/lib/ui-store';
import { AdjustmentFormDialog } from './adjustment-form-dialog';
import { AdjustmentsTable } from './adjustments-table';
import { DeleteAdjustmentDialog } from './delete-adjustment-dialog';
import { EditAdjustmentDialog } from './edit-adjustment-dialog';

export function AdjustmentsPage() {
  const setAdjustmentFormOpen = useUiStore((s) => s.setAdjustmentFormOpen);

  return (
    // Fills the viewport below the nav (h-14 + 1px border) and main's py-6, so only the table scrolls.
    <div className="flex h-[calc(100dvh-6.5rem-1px)] min-h-96 flex-col">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Adjustments</h1>
        <Button onClick={() => setAdjustmentFormOpen(true)}>
          <PlusIcon />
          Add adjustment
        </Button>
      </div>
      <AdjustmentsTable />
      <AdjustmentFormDialog />
      <EditAdjustmentDialog />
      <DeleteAdjustmentDialog />
    </div>
  );
}
