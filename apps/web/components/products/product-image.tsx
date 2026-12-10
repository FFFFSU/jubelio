'use client';

import { ImageOffIcon, Loader2Icon } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';

type Status = 'loading' | 'loaded' | 'error';

// Grey square with a spinner until the image loads, so the alt text never flashes.
// Key it by src: the status belongs to one image.
export function ProductImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [status, setStatus] = useState<Status>('loading');

  return (
    <div className={cn('relative aspect-square w-full overflow-hidden bg-muted', className)}>
      {status === 'loading' && (
        <Loader2Icon
          aria-hidden
          className="absolute inset-0 m-auto size-6 animate-spin text-muted-foreground"
        />
      )}
      {status === 'error' && (
        <ImageOffIcon
          aria-hidden
          className="absolute inset-0 m-auto size-6 text-muted-foreground"
        />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element -- user-entered URLs can be on any host */}
      <img
        // A cached image can finish before React attaches onLoad, so check it on mount too.
        ref={(img) => {
          if (img?.complete) setStatus(img.naturalWidth > 0 ? 'loaded' : 'error');
        }}
        src={src}
        alt={alt}
        loading="lazy"
        onLoad={() => setStatus('loaded')}
        onError={() => setStatus('error')}
        className={cn(
          'size-full object-cover transition-opacity',
          status !== 'loaded' && 'opacity-0',
        )}
      />
    </div>
  );
}
