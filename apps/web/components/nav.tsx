'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const links = [
  { href: '/products', label: 'Products' },
  { href: '/adjustments', label: 'Adjustments' },
];

export function Nav() {
  const pathname = usePathname();
  return (
    <header className="border-b">
      <nav className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4">
        <span className="font-semibold">Inventory</span>
        {links.map((link) => {
          const active = pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'text-sm transition-colors hover:text-foreground',
                active ? 'font-medium text-foreground' : 'text-muted-foreground',
              )}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
