'use client';

import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { errorMessage } from '@/lib/api';
import { useDeleteAdjustment } from '@/lib/queries';
import { useUiStore } from '@/lib/ui-store';

export function DeleteAdjustmentDialog() {
  const id = useUiStore((s) => s.deletingAdjustmentId);
  const setDeletingAdjustmentId = useUiStore((s) => s.setDeletingAdjustmentId);
  const deleteAdjustment = useDeleteAdjustment();

  function confirm() {
    if (id === null) return;
    deleteAdjustment.mutate(id, {
      onSuccess: () => toast.success(`Adjustment ${id} deleted`),
      // e.g. INSUFFICIENT_STOCK when deleting stock in that was already sold
      onError: (err) => toast.error(errorMessage(err)),
      onSettled: () => setDeletingAdjustmentId(null),
    });
  }

  return (
    <AlertDialog
      open={id !== null}
      onOpenChange={(open) => !open && !deleteAdjustment.isPending && setDeletingAdjustmentId(null)}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete adjustment {id}?</AlertDialogTitle>
          <AlertDialogDescription>
            This changes the product&apos;s stock. It is refused if stock would drop below 0.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteAdjustment.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={deleteAdjustment.isPending}
            onClick={confirm}
          >
            {deleteAdjustment.isPending ? 'Deleting…' : 'Delete'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
