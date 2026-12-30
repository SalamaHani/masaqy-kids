import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { BrandHeader } from '@/components/brand-header';
import { CapsuleStreaks } from '@/components/site/decor';
import { getDictionary, isLocale } from '@/lib/i18n';
import { IMAGES } from '@/lib/imagery';

export default async function AuthLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);

  return (
    <>
      <BrandHeader lang={lang} t={t} />
      <main className="mx-auto grid max-w-6xl gap-8 px-4 pb-16 sm:px-6 lg:grid-cols-[1fr_1.1fr] lg:items-start">
        <aside className="bg-brand relative isolate hidden flex-col overflow-hidden rounded-[2.25rem] text-white lg:flex lg:min-h-[36rem]">
          <CapsuleStreaks subtle />
          <div className="relative p-10">
            <p className="font-play max-w-[20ch] text-4xl leading-tight font-bold">
              {t.auth.brandTitle}
            </p>
            <p className="mt-5 max-w-[40ch] text-lg leading-relaxed text-plum-100">
              {t.auth.brandBody}
            </p>
          </div>
          <div className="relative mt-auto px-10 pb-10">
            <img
              src={IMAGES.parents.src}
              alt={IMAGES.parents.alt[lang]}
              width={IMAGES.parents.width}
              height={IMAGES.parents.height}
              className="aspect-[4/3] w-full rounded-[1.75rem] object-cover shadow-2xl shadow-violet-800/40 ring-4 ring-white/20"
            />
          </div>
        </aside>
        <section className="mx-auto w-full max-w-lg rounded-[2.25rem] bg-white p-6 shadow-xl shadow-plum-900/5 ring-1 ring-line sm:p-10">
          {children}
        </section>
      </main>
    </>
  );
}
