import Image from 'next/image';
import Link from 'next/link';
import { Suspense } from 'react';
import type { Dictionary, Locale } from '@/lib/i18n';
import { LanguageSwitch } from './language-switch';

/** Minimal header used until the real site navigation arrives in Step 8. */
export function BrandHeader({ lang, t }: { lang: Locale; t: Dictionary }) {
  const other: Locale = lang === 'ar' ? 'en' : 'ar';
  return (
    <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
      <Link href={`/${lang}`} className="rounded-lg">
        <Image
          src="/brand/logo.png"
          alt={t.common.logoAlt}
          width={792}
          height={232}
          priority
          className="h-12 w-auto"
        />
      </Link>
      <Suspense>
        <LanguageSwitch label={t.common.switchLanguage} target={other} />
      </Suspense>
    </header>
  );
}
