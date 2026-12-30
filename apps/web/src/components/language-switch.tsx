'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';

/** Same page in the other language: swaps the /ar or /en segment and keeps the query string. */
export function LanguageSwitch({ label, target }: { label: string; target: 'ar' | 'en' }) {
  const pathname = usePathname() ?? '/';
  const search = useSearchParams()?.toString();
  const rest = pathname.replace(/^\/(ar|en)(?=\/|$)/, '');
  const href = `/${target}${rest}${search ? `?${search}` : ''}`;
  return (
    <Link
      href={href}
      hrefLang={target}
      lang={target}
      className="rounded-full px-4 py-2 font-medium text-plum-700 hover:bg-plum-50"
    >
      {label}
    </Link>
  );
}
