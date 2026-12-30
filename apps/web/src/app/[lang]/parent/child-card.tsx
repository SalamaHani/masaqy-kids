import Link from 'next/link';
import { Badge, Button, buttonVariants } from '@masaqy/ui';
import { KidIcon } from '@/components/kid-icon';
import type { Dictionary, Locale } from '@/lib/i18n';
import { openKidsSpaceAction } from './actions';
import type { ChildData } from './forms';

export function ChildCard({
  child,
  t,
  lang,
}: {
  child: ChildData;
  t: Dictionary['parent'];
  lang: Locale;
}) {
  return (
    <article className="flex flex-col gap-4 rounded-card border border-line bg-white p-5">
      <div className="flex items-center gap-4">
        <KidIcon name={child.avatar} className="size-16 shrink-0" />
        <div className="min-w-0">
          <h3 className="truncate text-xl font-bold">{child.displayName}</h3>
          <div className="mt-1 flex flex-wrap gap-2">
            {child.ageGroup ? (
              <Badge tone="sky">{t.home.ageGroup.replace('{group}', child.ageGroup)}</Badge>
            ) : null}
            <Badge tone={child.hasPin ? 'success' : 'neutral'}>
              {child.hasPin ? t.home.pinSet : t.home.pinNotSet}
            </Badge>
          </div>
        </div>
      </div>
      <p className="text-sm text-ink-muted">
        {t.home.username}:{' '}
        <span dir="ltr" className="font-semibold text-ink">
          {child.username}
        </span>
      </p>
      <div className="mt-auto flex flex-wrap gap-2">
        <Link
          href={`/${lang}/parent/children/${child.id}`}
          className={buttonVariants({ intent: 'outline', size: 'sm' })}
        >
          {t.home.manage}
        </Link>
        <form action={openKidsSpaceAction}>
          <input type="hidden" name="lang" value={lang} />
          <input type="hidden" name="childId" value={child.id} />
          <Button type="submit" intent="action" size="sm" title={t.home.openKidsHint}>
            {t.home.openKids}
          </Button>
        </form>
      </div>
    </article>
  );
}
