import { notFound, redirect } from 'next/navigation';
import type { LearnerDashboard } from '@masaqy/contracts';
import { AchievementBadge, KidsNav } from '@/components/kids/kids-ui';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asChild } from '@/lib/session';

/** All achievements: earned first (newest first), then the ones still to earn. */
export default async function KidsAchievements({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.kids.achievements;
  const res = await asChild<LearnerDashboard>('/learn/dashboard');
  if (!res.ok) redirect(`/${lang}/kids/login`);
  const list = [...res.data.achievements].sort((a, b) =>
    a.earned !== b.earned
      ? a.earned
        ? -1
        : 1
      : (b.earnedAt ?? '').localeCompare(a.earnedAt ?? ''),
  );

  return (
    <div className="space-y-6">
      <KidsNav t={dict.kids.nav} lang={lang} current="achievements" />
      <div>
        <h1 className="font-play text-4xl font-bold text-plum-700">{t.title}</h1>
        <p className="mt-2 text-lg text-ink-soft">{t.intro}</p>
      </div>
      <ul className="grid gap-4 md:grid-cols-2">
        {list.map((a) => (
          <li key={a.key}>
            <AchievementBadge a={a} t={t} lang={lang} />
          </li>
        ))}
      </ul>
    </div>
  );
}
