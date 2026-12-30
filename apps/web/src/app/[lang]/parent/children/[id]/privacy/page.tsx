import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@/lib/i18n';
import { getConsents } from '../../../data';
import { ConsentsForm } from '../../../forms';

export default async function ChildPrivacyPage({
  params,
}: {
  params: Promise<{ lang: string; id: string }>;
}) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).parent;
  const { current, history } = await getConsents(id);
  const fmt = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold">{t.privacy.title}</h2>
        <p className="mt-2 max-w-[65ch] text-ink-soft">{t.privacy.body}</p>
      </div>
      <ConsentsForm t={t} lang={lang} childId={id} current={current} />
      <section aria-labelledby="history">
        <h3 id="history" className="mb-3 text-lg font-semibold">
          {t.privacy.history}
        </h3>
        {history.length ? (
          <ul className="space-y-2 text-sm">
            {history.map((h, i) => (
              <li key={i} className="flex flex-wrap gap-x-3 text-ink-soft">
                <span className="font-medium text-ink">
                  {t.privacy.types[h.type as keyof typeof t.privacy.types]?.title ?? h.type}
                </span>
                <span className={h.granted ? 'text-success' : 'text-danger'}>
                  {h.granted ? t.privacy.granted : t.privacy.withdrawn}
                </span>
                <time dateTime={h.createdAt}>{fmt.format(new Date(h.createdAt))}</time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-muted">{t.privacy.noHistory}</p>
        )}
      </section>
    </div>
  );
}
