'use client';

import { PlusIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/page-header';
import { FILL_VIEWPORT } from '@/lib/layout';
import { useUiStore } from '@/lib/ui-store';
import { cn } from '@/lib/utils';
import { AdjustmentDetailDialog } from './adjustment-detail-dialog';
import { AdjustmentFormDialog } from './adjustment-form-dialog';
import { AdjustmentsTable } from './adjustments-table';
import { DeleteAdjustmentDialog } from './delete-adjustment-dialog';
import { EditAdjustmentDialog } from './edit-adjustment-dialog';

export function AdjustmentsPage() {
  const setAdjustmentFormOpen = useUiStore((s) => s.setAdjustmentFormOpen);

  return (
    <div className={cn('flex flex-col', FILL_VIEWPORT)}>
      <PageHeader title="Adjustments">
        <Button onClick={() => setAdjustmentFormOpen(true)}>
          <PlusIcon />
          Add adjustment
        </Button>
      </PageHeader>
      <AdjustmentsTable />
      <AdjustmentDetailDialog />
      <AdjustmentFormDialog />
      <EditAdjustmentDialog />
      <DeleteAdjustmentDialog />
    </div>
  );
}
