import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FAQ_CATEGORIES } from '@masaqy/contracts';
import { buttonVariants } from '@masaqy/ui';
import { getFaq, tr } from '@/lib/cms';
import { getDictionary, isLocale } from '@/lib/i18n';
import { pageMetadata } from '@/lib/seo';
import { SiteBanner } from '@/components/site/site-banner';

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = (await getDictionary(lang)).site.faq;
  return pageMetadata(lang, '/faq', t.title, t.intro);
}

/** FAQ (requirements §4.9): published questions grouped by category, managed in the admin. */
export default async function FaqPage({ params }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [dict, faq] = await Promise.all([getDictionary(lang), getFaq()]);
  const t = dict.site.faq;
  const items = faq ?? [];
  const groups = FAQ_CATEGORIES.map((c) => ({
    category: c,
    items: items.filter((f) => f.category === c),
  })).filter((g) => g.items.length);

  // FAQPage structured data helps search engines show the answers
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((f) => ({
      '@type': 'Question',
      name: tr(f.question, lang),
      acceptedAnswer: { '@type': 'Answer', text: tr(f.answer, lang) },
    })),
  };

  return (
    <div className="pb-10">
      {items.length ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
        />
      ) : null}
      <SiteBanner
        title={t.title}
        lead={
          <>
            {t.intro}{' '}
            <Link
              href={`/${lang}/contact`}
              className="font-semibold text-white underline underline-offset-4"
            >
              {t.ask}
            </Link>
          </>
        }
      />

      {groups.length ? (
        <div className="mt-10 space-y-10">
          {groups.map((g) => (
            <section key={g.category} aria-labelledby={`faq-${g.category}`}>
              <h2 id={`faq-${g.category}`} className="mb-4 text-2xl font-bold">
                {dict.admin.faq.categories[g.category]}
              </h2>
              <div className="space-y-3">
                {g.items.map((f) => (
                  <details
                    key={f.id}
                    className="group rounded-card border border-line bg-white p-5 open:border-plum-200"
                  >
                    <summary className="cursor-pointer text-lg font-semibold marker:text-plum-600">
                      {tr(f.question, lang)}
                    </summary>
                    <p className="mt-3 max-w-[70ch] whitespace-pre-line text-ink-soft">
                      {tr(f.answer, lang)}
                    </p>
                  </details>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="mt-10 rounded-card border-2 border-dashed border-line-strong p-8 text-center">
          <p className="text-ink-soft">{t.empty}</p>
          <Link href={`/${lang}/contact`} className={buttonVariants({ className: 'mt-5' })}>
            {dict.site.nav.contact}
          </Link>
        </div>
      )}
    </div>
  );
}
