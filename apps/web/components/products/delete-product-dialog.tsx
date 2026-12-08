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
import { useDeleteProduct } from '@/lib/queries';
import { useUiStore } from '@/lib/ui-store';

export function DeleteProductDialog() {
  const { deletingSku, setDeletingSku } = useUiStore();
  const deleteProduct = useDeleteProduct();

  function confirm() {
    if (!deletingSku) return;
    deleteProduct.mutate(deletingSku, {
      onSuccess: () => {
        toast.success(`Deleted ${deletingSku}`);
        setDeletingSku(null);
      },
      onError: (err) => toast.error(errorMessage(err)),
    });
  }

  return (
    <AlertDialog
      open={deletingSku !== null}
      onOpenChange={(open) => !open && !deleteProduct.isPending && setDeletingSku(null)}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this product?</AlertDialogTitle>
          <AlertDialogDescription>
            {deletingSku} and all of its stock adjustments will be permanently deleted.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteProduct.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={deleteProduct.isPending}
            onClick={confirm}
          >
            {deleteProduct.isPending ? 'Deleting…' : 'Delete'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
