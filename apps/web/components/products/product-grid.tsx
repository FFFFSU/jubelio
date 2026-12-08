'use client';

import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { errorMessage } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { useInfiniteProducts } from '@/lib/queries';
import type { ProductListItem } from '@/lib/types';
import { useUiStore } from '@/lib/ui-store';
import { cn } from '@/lib/utils';

export function ProductGrid() {
  const {
    data,
    isPending,
    isError,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteProducts();
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasNextPage || isFetchingNextPage) return;
    // Re-created after each page loads, so it fires again if the sentinel is still in view.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) fetchNextPage();
      },
      { rootMargin: '300px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  if (isPending) return <Grid>{skeletons(8)}</Grid>;

  if (isError) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <p className="text-destructive">{errorMessage(error)}</p>
        <Button variant="outline" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const products = data.pages.flatMap((page) => page.data);
  if (products.length === 0) {
    return (
      <div className="rounded-xl border border-dashed py-16 text-center text-muted-foreground">
        No products yet. Import them from DummyJSON or add one.
      </div>
    );
  }

  return (
    <>
      <Grid>
        {products.map((product) => (
          <ProductCard key={product.sku} product={product} />
        ))}
        {isFetchingNextPage && skeletons(4)}
      </Grid>
      <div ref={sentinelRef} aria-hidden className="h-px" />
      {!hasNextPage && (
        <p className="py-8 text-center text-sm text-muted-foreground">
          You&apos;ve reached the end · {data.pages[0].meta.total} products
        </p>
      )}
    </>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{children}</div>;
}

function skeletons(count: number) {
  return Array.from({ length: count }, (_, i) => (
    <Card key={`skeleton-${i}`} className="pt-0">
      <Skeleton className="aspect-square w-full rounded-none" />
      <CardContent className="space-y-2">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/3" />
      </CardContent>
    </Card>
  ));
}

function ProductCard({ product }: { product: ProductListItem }) {
  const setSelectedSku = useUiStore((s) => s.setSelectedSku);

  return (
    <button
      type="button"
      onClick={() => setSelectedSku(product.sku)}
      className="group rounded-xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Card className="h-full transition-shadow group-hover:shadow-md">
        {/* eslint-disable-next-line @next/next/no-img-element -- user-entered URLs can be on any host */}
        <img
          src={product.image}
          alt={product.title}
          loading="lazy"
          className="aspect-square w-full bg-muted object-cover"
        />
        <CardHeader>
          <CardTitle className="line-clamp-2">{product.title}</CardTitle>
        </CardHeader>
        <CardContent className="mt-auto flex items-center justify-between gap-2">
          <span className="font-semibold">{formatMoney(product.price)}</span>
          <span className={cn(product.stock === 0 ? 'text-destructive' : 'text-muted-foreground')}>
            {product.stock} in stock
          </span>
        </CardContent>
      </Card>
    </button>
  );
}
