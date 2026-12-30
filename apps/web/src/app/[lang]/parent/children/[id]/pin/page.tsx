import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@/lib/i18n';
import { getChild } from '../../../data';
import { PinForm } from '../../../forms';

export default async function ChildPinPage({
  params,
}: {
  params: Promise<{ lang: string; id: string }>;
}) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.parent;
  const child = await getChild(id);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">{t.pin.title}</h2>
        <p className="mt-2 max-w-[60ch] text-ink-soft">{t.pin.body}</p>
        <p className="mt-3 font-semibold">
          {t.pin.username.split('{username}')[0]}
          <span dir="ltr" className="rounded-lg bg-plum-50 px-2 py-0.5 text-plum-700">
            {child.username}
          </span>
        </p>
      </div>
      <PinForm
        t={t}
        lang={lang}
        child={child}
        pictures={dict.pictures}
        chosenLabel={dict.kids.login.chosen}
        clearLabel={t.pin.clear}
      />
    </div>
  );
}
