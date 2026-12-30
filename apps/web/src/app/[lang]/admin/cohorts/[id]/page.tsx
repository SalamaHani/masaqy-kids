import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { AdminCohort } from '@masaqy/contracts';
import { Badge } from '@masaqy/ui';
import { AvailabilityBadge } from '@/components/catalog/catalog-ui';
import { tr } from '@/lib/cms';
import { formatDate } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import { courseOptions, trainerOptions } from '../../catalog-data';
import {
  CohortSettingsForm,
  DeleteCohortForm,
  EnrollmentSwitch,
  NewCohortForm,
  RescheduleForm,
  SessionRow,
} from '../../cohort-forms';
import { AssignmentsSection } from './assignments';
import { EnrollmentsSection } from './enrollments';

type Props = {
  params: Promise<{ lang: string; id: string }>;
  searchParams: Promise<{
    created?: string;
    courseId?: string;
    parent?: string;
    enrolled?: string;
  }>;
};

/** /admin/cohorts/new creates a group with its schedule; /admin/cohorts/<id> manages one. */
export default async function AdminCohort({ params, searchParams }: Props) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const isNew = id === 'new';
  if (!isNew && !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.admin;
  const c = t.cohorts;
  const [res, trainers, courses, sp] = await Promise.all([
    isNew ? null : asStaff<AdminCohort>(`/admin/catalog/cohorts/${id}`),
    trainerOptions(),
    courseOptions(lang),
    searchParams,
  ]);
  if (res && !res.ok) notFound();
  const cohort = res?.ok ? res.data : undefined;
  const back = (
    <Link
      href={`/${lang}/admin/cohorts`}
      className="text-sm font-medium text-blue-600 hover:underline"
    >
      {t.common.back}
    </Link>
  );

  if (!cohort) {
    return (
      <div className="space-y-5">
        {back}
        <h1 className="text-2xl font-bold text-plum-700">{c.newCohort}</h1>
        <div className="rounded-card border border-line bg-white p-5">
          <NewCohortForm
            t={t}
            lang={lang}
            courses={courses}
            trainers={trainers}
            courseId={sp.courseId}
            weekdayNames={dict.weekdays}
          />
        </div>
      </div>
    );
  }

  const minutes =
    cohort.sessions?.[0]?.minutes ??
    courses.find((x) => x.id === cohort.course.id)?.sessionMinutes ??
    90;

  return (
    <div className="space-y-5">
      {back}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-plum-700">{tr(cohort.course.name, lang)}</h1>
          <p className="text-ink-muted">
            {formatDate(cohort.startsAt, lang)} – {formatDate(cohort.endsAt, lang)}
          </p>
        </div>
        <span className="flex flex-wrap gap-4">
          <Link
            href={`/${lang}/trainer/groups/${cohort.id}`}
            className="text-sm font-medium text-blue-600 hover:underline"
          >
            {c.report}
          </Link>
          <Link
            href={`/${lang}/courses/${cohort.course.slug}`}
            className="text-sm font-medium text-blue-600 hover:underline"
          >
            {c.view}
          </Link>
        </span>
      </div>
      {sp.created ? (
        <p role="status" className="rounded-xl bg-success-bg px-3 py-2 text-sm text-success">
          {c.created}
        </p>
      ) : null}

      <section
        aria-labelledby="registration"
        className="rounded-card border border-line bg-white p-5"
      >
        <h2 id="registration" className="text-lg font-bold">
          {c.registration}
        </h2>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          {cohort.status === 'CANCELLED' ? (
            <Badge tone="warning">{c.statuses.CANCELLED}</Badge>
          ) : (
            <AvailabilityBadge t={dict.catalog} value={cohort.availability} />
          )}
          {cohort.enrollmentClosed ? <Badge tone="neutral">{c.manualClosed}</Badge> : null}
          <span className="text-ink-muted">
            {c.seats
              .replace('{taken}', String(cohort.seatsTaken))
              .replace('{total}', String(cohort.capacity))}
          </span>
        </div>
        {cohort.status === 'ACTIVE' ? (
          <div className="mt-4">
            <EnrollmentSwitch t={t} lang={lang} cohort={cohort} />
          </div>
        ) : null}
      </section>

      <div className="rounded-card border border-line bg-white p-5">
        <CohortSettingsForm key={cohort.id} t={t} lang={lang} cohort={cohort} trainers={trainers} />
      </div>

      <section aria-labelledby="sessions" className="rounded-card border border-line bg-white p-5">
        <h2 id="sessions" className="text-lg font-bold">
          {c.sessionsTitle} ({cohort.sessionsCount})
        </h2>
        <div className="mt-2 divide-y divide-line">
          {(cohort.sessions ?? []).map((s) => (
            <SessionRow
              key={`${s.id}-${s.startsAt}`}
              t={t}
              lang={lang}
              cohortId={cohort.id}
              session={s}
              label={formatDate(s.startsAt, lang)}
            />
          ))}
        </div>
      </section>

      <AssignmentsSection t={t} lang={lang} cohortId={cohort.id} />

      <EnrollmentsSection
        t={t}
        lang={lang}
        cohortId={cohort.id}
        parentEmail={sp.parent}
        enrolled={!!sp.enrolled}
      />

      <RescheduleForm
        t={t}
        lang={lang}
        cohort={cohort}
        weekdayNames={dict.weekdays}
        minutes={minutes}
      />
      <DeleteCohortForm t={t} lang={lang} id={cohort.id} />
    </div>
  );
}
