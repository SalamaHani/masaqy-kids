import { notFound } from 'next/navigation';
import { cmsMetadata } from '@/components/cms/cms-page';
import { CmsSections } from '@/components/cms/sections';
import { OfflineNotice } from '@/components/site/offline-notice';
import { getCmsPage, getFaq, tr } from '@/lib/cms';
import { getDictionary, isLocale } from '@/lib/i18n';
import { isPublicApiOffline } from '@/lib/public-api-mode';
import { PartnershipForm } from '../public-forms';

type Props = { params: Promise<{ lang: string }> };

export const generateMetadata = cmsMetadata('schools');

export default async function SchoolsPage({ params }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [t, page, faq] = await Promise.all([getDictionary(lang), getCmsPage('schools'), getFaq()]);
  if (!page) notFound();
  const partnershipFaq = (faq ?? []).filter((f) => f.category === 'PARTNERSHIPS');

  return (
    <>
      <CmsSections page={page} lang={lang} />
      {partnershipFaq.length ? (
        <section className="py-8" aria-labelledby="faq-title">
          <h2 id="faq-title" className="mb-4 text-3xl font-bold text-plum-700">
            {t.admin.faq.categories.PARTNERSHIPS}
          </h2>
          <div className="space-y-3">
            {partnershipFaq.map((f) => (
              <details key={f.id} className="rounded-card border border-line bg-white p-5">
                <summary className="cursor-pointer font-semibold">{tr(f.question, lang)}</summary>
                <p className="mt-3 text-ink-soft">{tr(f.answer, lang)}</p>
              </details>
            ))}
          </div>
        </section>
      ) : null}
      <section
        id="form"
        aria-labelledby="form-title"
        className="mt-4 scroll-mt-6 rounded-card border border-line bg-white p-6 sm:p-8"
      >
        <h2 id="form-title" className="mb-6 text-2xl font-bold text-plum-700">
          {t.forms.partnership.title}
        </h2>
        {isPublicApiOffline ? (
          <OfflineNotice title={t.site.offline.title} body={t.site.offline.form} />
        ) : (
          <PartnershipForm t={t.forms} lang={lang} />
        )}
      </section>
    </>
  );
}
