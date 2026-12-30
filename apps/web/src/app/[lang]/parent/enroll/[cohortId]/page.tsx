import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ageFromBirthYear, formatSar, type Localized } from '@masaqy/contracts';
import { buttonVariants } from '@masaqy/ui';
import { tr } from '@/lib/cms';
import { formatDateTime } from '@/lib/datetime';
import { callGateway } from '@/lib/gateway';
import { getDictionary, isLocale } from '@/lib/i18n';
import { getChildren } from '../../data';
import { CheckoutForm } from '../../forms';

type Props = { params: Promise<{ lang: string; cohortId: string }> };

interface CohortDetail {
  course: {
    slug: string;
    name: Localized;
    program: { name: Localized };
    ageMin: number;
    ageMax: number;
    priceHalalas: number;
    sessionMinutes: number;
  };
  cohort: { id: string; availability: string; location: Localized; trainerName: string | null; seatsLeft: number };
  sessions: { startsAt: string; minutes: number }[];
}

/** shown to the parent; billing's CHECKOUT_HOLD_MINUTES (default 30) is the real limit */
const HOLD_MINUTES = 30;

/**
 * Registration (requirements §10, steps 4–7): review the course, the schedule and the price,
 * choose the child, accept the terms, then go to Moyasar's payment page.
 */
export default async function EnrollPage({ params }: Props) {
  const { lang, cohortId } = await params;
  if (!isLocale(lang) || !/^[0-9a-f-]{36}$/.test(cohortId)) notFound();
  const [dict, res, kids] = await Promise.all([
    getDictionary(lang),
    callGateway<CohortDetail>(`/catalog/cohorts/${cohortId}`),
    getChildren(),
  ]);
  if (!res.ok) notFound();
  const { course, cohort, sessions } = res.data;
  const t = dict.parent;
  const e = t.enroll;
  const free = course.priceHalalas === 0;
  const price = free ? e.free : formatSar(course.priceHalalas, lang);

  return (
    <div className="space-y-6">
      <Link href={`/${lang}/courses/${course.slug}`} className="font-medium text-blue-600 hover:underline">
        {e.back}
      </Link>
      <h1 className="text-3xl font-bold text-plum-700">{e.title}</h1>

      <section aria-labelledby="summary" className="space-y-4 rounded-card border border-line bg-white p-6">
        <h2 id="summary" className="sr-only">
          {e.course}
        </h2>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-ink-muted">{tr(course.program.name, lang)}</p>
            <p className="text-2xl font-bold">{tr(course.name, lang)}</p>
            <p className="text-ink-soft">{e.ages.replace('{min}', String(course.ageMin)).replace('{max}', String(course.ageMax))}</p>
          </div>
          <p className="text-end">
            <span className="block text-sm text-ink-muted">{e.price}</span>
            <span className="text-2xl font-bold text-plum-700">{price}</span>
          </p>
        </div>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-ink-muted">{e.location}</dt>
            <dd>{tr(cohort.location, lang) || e.online}</dd>
          </div>
          {cohort.trainerName ? (
            <div>
              <dt className="text-sm text-ink-muted">{dict.catalog.cohorts.trainer}</dt>
              <dd>{cohort.trainerName}</dd>
            </div>
          ) : null}
        </dl>
        <details className="rounded-xl bg-paper p-4" open={sessions.length <= 8}>
          <summary className="cursor-pointer font-semibold">
            {e.sessions.replace('{n}', String(sessions.length))}
          </summary>
          <ol className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
            {sessions.map((s) => (
              <li key={s.startsAt}>{formatDateTime(s.startsAt, lang)}</li>
            ))}
          </ol>
        </details>
      </section>

      <section className="rounded-card border border-line bg-white p-6">
        {cohort.availability !== 'open' ? (
          <p role="alert" className="text-lg">
            {e.notOpen}
          </p>
        ) : kids.length ? (
          <CheckoutForm
            t={t}
            lang={lang}
            cohortId={cohort.id}
            holdMinutes={HOLD_MINUTES}
            payLabel={free ? e.enrollFree : e.pay.replace('{amount}', price)}
            children={kids.map((k) => {
              const age = ageFromBirthYear(k.birthYear);
              const fits = age >= course.ageMin && age <= course.ageMax;
              return {
                id: k.id,
                disabled: !fits,
                label: `${k.displayName} · ${(fits ? e.ageOk : e.ageNo).replace('{age}', String(age))}`,
              };
            })}
          />
        ) : (
          <div className="space-y-3">
            <p>{e.noChildren}</p>
            <Link href={`/${lang}/parent/children/new`} className={buttonVariants()}>
              {e.addChild}
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
