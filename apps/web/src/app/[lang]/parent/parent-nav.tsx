'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@masaqy/ui';

export function ParentNav({
  label,
  items,
  variant = 'side',
}: {
  lang: string;
  label: string;
  items: { href: string; label: string; exact?: boolean }[];
  /** side: vertical on large screens (main menu); tabs: always a horizontal row */
  variant?: 'side' | 'tabs';
}) {
  const pathname = usePathname();
  return (
    <nav aria-label={label}>
      <ul className={cn('flex gap-2 overflow-x-auto', variant === 'side' && 'lg:flex-col')}>
        {items.map((item) => {
          const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'block rounded-full px-4 py-2 font-medium whitespace-nowrap',
                  active
                    ? 'bg-plum-600 text-white'
                    : 'text-ink-soft hover:bg-plum-50 hover:text-plum-700',
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
