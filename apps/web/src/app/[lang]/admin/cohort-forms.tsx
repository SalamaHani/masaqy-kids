'use client';

import { useActionState } from 'react';
import { WEEKDAYS, type AdminCohort, type CohortSession } from '@masaqy/contracts';
import { Checkbox, Field, Input, Select } from '@masaqy/ui';
import { toSaudiLocalInput } from '@/lib/datetime';
import type { Dictionary, Locale } from '@/lib/i18n';
import type { AdminState } from './actions';
import { Status, Submit } from './admin-forms';
import {
  createCohortAction,
  deleteCohortAction,
  enrollmentAction,
  moveSessionAction,
  rescheduleAction,
  updateCohortAction,
} from './cohort-actions';

type T = Dictionary['admin'];
type Option = { id: string; label: string };
const idle: AdminState = { status: 'idle' };

function Hidden({ lang, id }: { lang: Locale; id?: string }) {
  return (
    <>
      <input type="hidden" name="lang" value={lang} />
      {id ? <input type="hidden" name="id" value={id} /> : null}
    </>
  );
}

/** Weekly pattern fields shared by "create" and "rebuild the schedule". */
function ScheduleFields({
  t,
  weekdayNames,
  minutes,
  count,
}: {
  t: T;
  weekdayNames: string[];
  minutes: number;
  count: number;
}) {
  const c = t.cohorts;
  return (
    <fieldset className="min-w-0 space-y-3 rounded-xl border border-line p-3">
      <legend className="px-1 text-sm font-semibold">{c.schedule}</legend>
      <p className="text-sm text-ink-muted">{c.scheduleHint}</p>
      <div className="grid gap-3 md:grid-cols-4">
        <Field label={c.startsOn} required>
          {(p) => <Input {...p} name="startsOn" type="date" required />}
        </Field>
        <Field label={c.startTime} hint={t.cohorts.timeHint} required>
          {(p) => <Input {...p} name="startTime" type="time" defaultValue="16:00" required />}
        </Field>
        <Field label={c.count} required>
          {(p) => (
            <Input
              {...p}
              name="count"
              type="number"
              min={1}
              max={200}
              defaultValue={count}
              required
            />
          )}
        </Field>
        <Field label={c.minutes} required>
          {(p) => (
            <Input
              {...p}
              name="minutes"
              type="number"
              min={15}
              max={480}
              defaultValue={minutes}
              required
            />
          )}
        </Field>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">{c.weekdays}</legend>
        <div className="flex flex-wrap gap-4">
          {WEEKDAYS.map((d) => (
            <Checkbox key={d} name="weekdays" value={String(d)} label={weekdayNames[d]!} />
          ))}
        </div>
      </fieldset>
    </fieldset>
  );
}

function SettingsFields({
  t,
  cohort,
  trainers,
}: {
  t: T;
  cohort?: AdminCohort;
  trainers: Option[];
}) {
  const c = t.cohorts;
  return (
    <>
      <Field label={c.trainer} hint={trainers.length ? undefined : c.noTrainers}>
        {(p) => (
          <Select {...p} name="trainerId" defaultValue={cohort?.trainerId ?? ''}>
            <option value="">{c.noTrainer}</option>
            {trainers.map((tr) => (
              <option key={tr.id} value={tr.id}>
                {tr.label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={`${c.location} · ${t.common.arabic}`}>
          {(p) => (
            <Input
              {...p}
              name="locationAr"
              dir="rtl"
              maxLength={300}
              defaultValue={cohort?.location.ar}
            />
          )}
        </Field>
        <Field label={`${c.location} · ${t.common.english}`}>
          {(p) => (
            <Input
              {...p}
              name="locationEn"
              dir="ltr"
              maxLength={300}
              defaultValue={cohort?.location.en}
            />
          )}
        </Field>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label={c.capacity} required>
          {(p) => (
            <Input
              {...p}
              name="capacity"
              type="number"
              min={1}
              max={200}
              defaultValue={cohort?.capacity ?? 12}
              required
            />
          )}
        </Field>
        <Field label={c.opensAt} hint={c.timeHint}>
          {(p) => (
            <Input
              {...p}
              name="opensAt"
              type="datetime-local"
              defaultValue={toSaudiLocalInput(cohort?.enrollmentOpensAt ?? null)}
            />
          )}
        </Field>
        <Field label={c.closesAt} hint={c.timeHint}>
          {(p) => (
            <Input
              {...p}
              name="closesAt"
              type="datetime-local"
              defaultValue={toSaudiLocalInput(cohort?.enrollmentClosesAt ?? null)}
            />
          )}
        </Field>
      </div>
      <Checkbox name="published" label={c.published} defaultChecked={cohort?.published ?? false} />
    </>
  );
}

export function NewCohortForm({
  t,
  lang,
  courses,
  trainers,
  courseId,
  weekdayNames,
}: {
  t: T;
  lang: Locale;
  courses: (Option & { sessionsCount: number; sessionMinutes: number })[];
  trainers: Option[];
  courseId?: string;
  weekdayNames: string[];
}) {
  const [state, action] = useActionState(createCohortAction, idle);
  const course = courses.find((c) => c.id === courseId) ?? courses[0];
  return (
    <form action={action} className="space-y-5">
      <Hidden lang={lang} />
      <Field label={t.cohorts.course} required>
        {(p) => (
          <Select {...p} name="courseId" defaultValue={course?.id} required>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <SettingsFields t={t} trainers={trainers} />
      <ScheduleFields
        t={t}
        weekdayNames={weekdayNames}
        count={course?.sessionsCount ?? 8}
        minutes={course?.sessionMinutes ?? 90}
      />
      <Status state={state} />
      <Submit label={t.common.save} />
    </form>
  );
}

export function CohortSettingsForm({
  t,
  lang,
  cohort,
  trainers,
}: {
  t: T;
  lang: Locale;
  cohort: AdminCohort;
  trainers: Option[];
}) {
  const [state, action] = useActionState(updateCohortAction, idle);
  return (
    <form action={action} className="space-y-5">
      <Hidden lang={lang} id={cohort.id} />
      <SettingsFields t={t} cohort={cohort} trainers={trainers} />
      <Field label={t.cohorts.status}>
        {(p) => (
          <Select {...p} name="status" defaultValue={cohort.status}>
            <option value="ACTIVE">{t.cohorts.statuses.ACTIVE}</option>
            <option value="CANCELLED">{t.cohorts.statuses.CANCELLED}</option>
          </Select>
        )}
      </Field>
      <Status state={state} />
      <Submit label={t.common.save} />
    </form>
  );
}

/** The explicit open / close registration switch (requirements: open and close enrollment). */
export function EnrollmentSwitch({ t, lang, cohort }: { t: T; lang: Locale; cohort: AdminCohort }) {
  const [state, action] = useActionState(enrollmentAction, idle);
  const open = !cohort.enrollmentClosed;
  return (
    <form action={action} className="space-y-2">
      <Hidden lang={lang} id={cohort.id} />
      <input type="hidden" name="open" value={open ? 'false' : 'true'} />
      <Submit
        label={open ? t.cohorts.closeNow : t.cohorts.openNow}
        intent={open ? 'danger' : 'primary'}
      />
      <Status state={state} />
    </form>
  );
}

export function RescheduleForm({
  t,
  lang,
  cohort,
  weekdayNames,
  minutes,
}: {
  t: T;
  lang: Locale;
  cohort: AdminCohort;
  weekdayNames: string[];
  minutes: number;
}) {
  const [state, action] = useActionState(rescheduleAction, idle);
  return (
    <details className="rounded-card border border-line bg-white p-4">
      <summary className="cursor-pointer font-medium">{t.cohorts.reschedule}</summary>
      <form action={action} className="mt-3 space-y-3">
        <p className="text-sm text-warning">{t.cohorts.rescheduleHint}</p>
        <Hidden lang={lang} id={cohort.id} />
        <ScheduleFields
          t={t}
          weekdayNames={weekdayNames}
          count={cohort.sessionsCount}
          minutes={minutes}
        />
        <Status state={state} />
        <Submit label={t.cohorts.reschedule} />
      </form>
    </details>
  );
}

export function SessionRow({
  t,
  lang,
  cohortId,
  session,
  label,
}: {
  t: T;
  lang: Locale;
  cohortId: string;
  session: CohortSession;
  label: string;
}) {
  const [state, action] = useActionState(moveSessionAction, idle);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3 py-3">
      <Hidden lang={lang} id={cohortId} />
      <input type="hidden" name="sessionId" value={session.id} />
      <span className="w-24 text-sm font-semibold">
        {t.cohorts.session.replace('{n}', String(session.index))}
      </span>
      <Field label={label}>
        {(p) => (
          <Input
            {...p}
            name="startsAt"
            type="datetime-local"
            defaultValue={toSaudiLocalInput(session.startsAt)}
            required
          />
        )}
      </Field>
      <div className="w-28">
        <Field label={t.cohorts.minutes}>
          {(p) => (
            <Input
              {...p}
              name="minutes"
              type="number"
              min={15}
              max={480}
              defaultValue={session.minutes}
              required
            />
          )}
        </Field>
      </div>
      <Submit label={t.cohorts.move} />
      <Status state={state} />
    </form>
  );
}

export function DeleteCohortForm({ t, lang, id }: { t: T; lang: Locale; id: string }) {
  const [state, action] = useActionState(deleteCohortAction, idle);
  return (
    <details className="rounded-card border border-line bg-white p-4">
      <summary className="cursor-pointer font-medium text-danger">{t.cohorts.deleteCohort}</summary>
      <form action={action} className="mt-3 space-y-2">
        <Hidden lang={lang} id={id} />
        <Submit label={t.pages.confirmDelete} intent="danger" />
        <Status state={state} />
      </form>
    </details>
  );
}
