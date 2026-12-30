'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@masaqy/ui';

export interface NavItem {
  href: string;
  label: string;
}

/** Main menu links with the current page marked (aria-current). */
export function NavLinks({
  items,
  className,
  itemClassName,
}: {
  items: NavItem[];
  className?: string;
  itemClassName?: string;
}) {
  const pathname = usePathname();
  return (
    <ul className={className}>
      {items.map((item) => {
        // home is active only on itself; other items also on their sub-pages
        const isHome = /^\/(ar|en)$/.test(item.href);
        const active = isHome
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative block rounded-full px-3.5 py-2 font-medium whitespace-nowrap transition-colors',
                active
                  ? 'bg-lilac-100 text-plum-700'
                  : 'text-ink-soft hover:bg-lilac-50 hover:text-plum-700',
                itemClassName,
              )}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
