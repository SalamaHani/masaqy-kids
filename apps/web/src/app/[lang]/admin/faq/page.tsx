import { notFound } from 'next/navigation';
import { Badge, Button } from '@masaqy/ui';
import { tr } from '@/lib/cms';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import { deleteFaqAction } from '../actions';
import { FaqForm, type FaqData } from '../admin-forms';

export default async function AdminFaq({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).admin;
  const res = await asStaff<FaqData[]>('/admin/cms/faq');
  if (!res.ok) return <p role="alert">{t.common.noPermission}</p>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-plum-700">{t.nav.faq}</h1>
      <p className="text-ink-soft">{t.faq.intro}</p>
      <details className="rounded-card border-2 border-dashed border-line-strong bg-white p-4">
        <summary className="cursor-pointer font-semibold text-plum-700">{t.faq.new}</summary>
        <div className="mt-4">
          <FaqForm t={t} lang={lang} />
        </div>
      </details>
      <ul className="space-y-3">
        {res.data.map((f) => (
          <li key={f.id}>
            <details className="rounded-card border border-line bg-white">
              <summary className="flex cursor-pointer flex-wrap items-center gap-2 p-4">
                <span className="font-semibold">{tr(f.question, lang)}</span>
                <Badge tone="blue">
                  {t.faq.categories[f.category as keyof typeof t.faq.categories]}
                </Badge>
                <Badge tone={f.published ? 'success' : 'warning'}>
                  {f.published ? t.common.published : t.common.draft}
                </Badge>
              </summary>
              <div className="space-y-4 border-t border-line p-4">
                <FaqForm t={t} lang={lang} item={f} />
                <form action={deleteFaqAction}>
                  <input type="hidden" name="lang" value={lang} />
                  <input type="hidden" name="id" value={f.id} />
                  <Button type="submit" size="sm" intent="danger">
                    {t.common.delete}
                  </Button>
                </form>
              </div>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}
