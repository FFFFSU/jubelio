'use client';

import { SearchIcon, XIcon } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type SearchFieldProps = Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange' | 'type'> & {
  value: string;
  onValueChange: (value: string) => void;
};

// A search input with a leading search icon and a trailing clear (x) button while it has text.
export function SearchField({ value, onValueChange, className, ...props }: SearchFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className={cn('relative', className)}>
      <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        {...props}
        ref={inputRef}
        type="search"
        // Hides the browser's own clear button so there's only ours.
        className="px-8 [&::-webkit-search-cancel-button]:appearance-none"
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
      />
      {value && (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="Clear search"
          className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground"
          onClick={() => {
            onValueChange('');
            inputRef.current?.focus();
          }}
        >
          <XIcon strokeWidth={3} />
        </Button>
      )}
    </div>
  );
}
