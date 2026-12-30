import { notFound } from 'next/navigation';
import type { SiteSettings } from '@masaqy/contracts';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import { SettingsForm } from '../admin-forms';

export default async function AdminSettings({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).admin;
  const res = await asStaff<SiteSettings>('/admin/cms/settings');
  if (!res.ok) return <p role="alert">{t.common.noPermission}</p>;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-plum-700">{t.nav.settings}</h1>
      <p className="text-ink-soft">{t.settings.intro}</p>
      <div className="rounded-card border border-line bg-white p-5">
        <SettingsForm t={t} lang={lang} settings={res.data} />
      </div>
    </div>
  );
}
