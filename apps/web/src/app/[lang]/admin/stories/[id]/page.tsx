import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { AdminStory } from '@masaqy/contracts';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import { StoryEditor } from '../story-forms';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export default async function EditStory({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string; id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const { lang, id } = await params;
  if (!isLocale(lang) || !UUID.test(id)) notFound();
  const { created } = await searchParams;
  const t = (await getDictionary(lang)).admin;
  const res = await asStaff<AdminStory>(`/admin/activities/stories/${id}`);
  if (!res.ok && res.status === 404) notFound();
  if (!res.ok) return <p role="alert">{t.common.noPermission}</p>;
  return (
    <div className="space-y-4">
      <Link href={`/${lang}/admin/stories`} className="font-semibold text-blue-600 hover:underline">
        {t.stories.back}
      </Link>
      <h1 className="text-2xl font-bold text-plum-700">{res.data.title[lang]}</h1>
      {created ? (
        <p role="status" className="rounded-xl bg-success-bg p-3 font-semibold text-success">
          {t.stories.created}
        </p>
      ) : null}
      <StoryEditor key={res.data.updatedAt} t={t} lang={lang} story={res.data} />
    </div>
  );
}
