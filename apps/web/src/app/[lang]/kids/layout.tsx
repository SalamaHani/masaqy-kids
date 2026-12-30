import Image from 'next/image';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { CapsuleStreaks } from '@/components/site/decor';
import { getDictionary, isLocale } from '@/lib/i18n';

export const metadata = { robots: { index: false, follow: false } };

/**
 * The kids space frame: big type, soft corners, no links out of the space,
 * no ads, no chat (requirements §6.4, §13).
 */
export default async function KidsLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);

  return (
    <div
      data-surface="kids"
      className="relative isolate min-h-dvh bg-gradient-to-b from-sky-200 via-sky-200/50 to-lilac-100"
    >
      <CapsuleStreaks subtle className="-z-10" />
      <header className="mx-auto flex max-w-5xl items-center px-4 py-4 sm:px-6">
        {/* the logo is not a link: children stay inside their space */}
        <Image
          src="/brand/logo.png"
          alt={dict.common.logoAlt}
          width={792}
          height={232}
          priority
          className="h-11 w-auto"
        />
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">{children}</main>
    </div>
  );
}
