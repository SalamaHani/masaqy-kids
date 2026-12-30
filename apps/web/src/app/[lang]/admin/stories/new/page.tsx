import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@/lib/i18n';
import { myPermissions } from '@/lib/session';
import { StoryEditor } from '../story-forms';

export default async function NewStory({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).admin;
  if (!(await myPermissions()).includes('activities.manage'))
    return <p role="alert">{t.common.noPermission}</p>;
  return (
    <div className="space-y-4">
      <Link href={`/${lang}/admin/stories`} className="font-semibold text-blue-600 hover:underline">
        {t.stories.back}
      </Link>
      <h1 className="text-2xl font-bold text-plum-700">{t.stories.new}</h1>
      <StoryEditor t={t} lang={lang} />
    </div>
  );
}
