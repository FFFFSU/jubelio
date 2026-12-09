import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface TablePaginationProps {
  pageIndex: number;
  pageCount: number;
  total: number | undefined;
  noun: string;
  canPrevious: boolean;
  canNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
}

export function TablePagination(props: TablePaginationProps) {
  const { pageIndex, pageCount, total, noun, canPrevious, canNext, onPrevious, onNext } = props;
  return (
    <div className="flex items-center justify-between gap-4 pt-3">
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {total ? `Page ${pageIndex + 1} of ${pageCount} · ${total} ${noun}` : ''}
      </p>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={onPrevious} disabled={!canPrevious}>
          <ChevronLeftIcon />
          Previous
        </Button>
        <Button variant="outline" size="sm" onClick={onNext} disabled={!canNext}>
          Next
          <ChevronRightIcon />
        </Button>
      </div>
    </div>
  );
}
