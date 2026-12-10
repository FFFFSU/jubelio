import type { Metadata } from 'next';
import { LoginForm } from '@/components/auth/login-form';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Log in · Inventory' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = await searchParams;
  // Only same-site paths: "//evil.com" or "https://..." would make this an open redirect.
  const redirectTo =
    typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') ? next : '/products';

  return (
    // Mobile: the gradient fills the screen behind a title and the form card (z-stacked).
    // lg: two columns, gradient panel left and the form card right.
    <div className="relative grid min-h-dvh lg:grid-cols-2">
      <div className="absolute inset-0 flex flex-col justify-end overflow-hidden bg-linear-to-br from-primary via-primary/85 to-sky-400 p-12 text-primary-foreground lg:relative">
        {/* Soft light blobs over the gradient; purely decorative. */}
        <div
          aria-hidden
          className="absolute -top-24 -right-24 size-72 rounded-full bg-white/15 blur-3xl"
        />
        <div
          aria-hidden
          className="absolute -bottom-32 -left-16 size-96 rounded-full bg-sky-300/30 blur-3xl"
        />
        <Brand className="relative hidden lg:block" />
      </div>
      <div className="relative flex flex-col items-center justify-center gap-6 px-4 py-12">
        <Brand className="w-full max-w-sm text-primary-foreground lg:hidden" />
        <div className="w-full max-w-sm rounded-xl border bg-card p-6 text-card-foreground shadow-sm">
          <LoginForm redirectTo={redirectTo} />
        </div>
      </div>
    </div>
  );
}

function Brand({ className }: { className?: string }) {
  return (
    <div className={cn('space-y-2', className)}>
      <p className="text-3xl font-semibold lg:text-4xl">Inventory</p>
      <p className="text-primary-foreground/80 lg:max-w-sm lg:text-lg">
        Products and stock adjustments, in one place.
      </p>
    </div>
  );
}
