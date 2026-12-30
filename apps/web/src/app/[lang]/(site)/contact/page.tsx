import { notFound } from 'next/navigation';
import { cmsMetadata } from '@/components/cms/cms-page';
import { CmsSections } from '@/components/cms/sections';
import { OfflineNotice } from '@/components/site/offline-notice';
import { getCmsPage, getSettings, tr } from '@/lib/cms';
import { getDictionary, isLocale } from '@/lib/i18n';
import { isPublicApiOffline } from '@/lib/public-api-mode';
import { ContactForm } from '../public-forms';

type Props = { params: Promise<{ lang: string }> };

export const generateMetadata = cmsMetadata('contact');

export default async function ContactPage({ params }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [t, page, settings] = await Promise.all([
    getDictionary(lang),
    getCmsPage('contact'),
    getSettings(),
  ]);
  if (!page) notFound();
  const c = t.forms.contact;

  const details = settings
    ? [
        {
          label: c.phoneLabel,
          value: settings.phone,
          href: settings.phone ? `tel:${settings.phone}` : '',
        },
        {
          label: c.whatsappLabel,
          value: settings.whatsapp,
          href: settings.whatsapp ? `https://wa.me/${settings.whatsapp.replace('+', '')}` : '',
        },
        {
          label: c.emailLabel,
          value: settings.email,
          href: settings.email ? `mailto:${settings.email}` : '',
        },
        { label: c.addressLabel, value: tr(settings.address, lang), href: '' },
      ].filter((d) => d.value)
    : [];

  return (
    <>
      <CmsSections page={page} lang={lang} />
      <div className="grid gap-8 lg:grid-cols-[2fr_1fr]">
        <section
          id="form"
          aria-labelledby="form-title"
          className="rounded-card border border-line bg-white p-6 sm:p-8"
        >
          <h2 id="form-title" className="mb-6 text-2xl font-bold text-plum-700">
            {c.title}
          </h2>
          {isPublicApiOffline ? (
            <OfflineNotice title={t.site.offline.title} body={t.site.offline.form} />
          ) : (
            <ContactForm t={t.forms} lang={lang} />
          )}
        </section>
        {details.length ? (
          <aside aria-labelledby="details-title" className="rounded-card bg-plum-50 p-6">
            <h2 id="details-title" className="mb-4 text-xl font-bold text-plum-700">
              {c.details}
            </h2>
            <dl className="space-y-3">
              {details.map((d) => (
                <div key={d.label}>
                  <dt className="text-sm text-ink-muted">{d.label}</dt>
                  <dd className="font-medium">
                    {d.href ? (
                      <a
                        href={d.href}
                        dir={
                          d.href.startsWith('mailto') ||
                          d.href.startsWith('tel') ||
                          d.href.startsWith('https')
                            ? 'ltr'
                            : undefined
                        }
                        className="text-blue-600 hover:underline"
                      >
                        {d.value}
                      </a>
                    ) : (
                      d.value
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </aside>
        ) : null}
      </div>
    </>
  );
}
