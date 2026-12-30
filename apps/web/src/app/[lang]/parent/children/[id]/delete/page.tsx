import { notFound } from 'next/navigation';
import { Button } from '@masaqy/ui';
import { getDictionary, isLocale } from '@/lib/i18n';
import { deleteChildAction } from '../../../actions';
import { getChild } from '../../../data';

/** A separate page instead of a browser confirm() dialog: clear, accessible, and impossible to trigger by accident. */
export default async function DeleteChildPage({
  params,
}: {
  params: Promise<{ lang: string; id: string }>;
}) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).parent;
  const child = await getChild(id);

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-danger">{t.remove.title}</h2>
      <p className="max-w-[60ch] text-ink-soft">
        {t.remove.body.replace('{name}', child.displayName)}
      </p>
      <form action={deleteChildAction}>
        <input type="hidden" name="lang" value={lang} />
        <input type="hidden" name="childId" value={child.id} />
        <Button type="submit" intent="danger">
          {t.remove.confirm}
        </Button>
      </form>
    </div>
  );
}
