'use client';

import { useActionState } from 'react';
import type { Assignment, StaffSubmission } from '@masaqy/contracts';
import { Checkbox, Field, Input, Textarea } from '@masaqy/ui';
import { toSaudiLocalInput } from '@/lib/datetime';
import type { Dictionary, Locale } from '@/lib/i18n';
import type { AdminState } from './actions';
import type { StaffArea } from './assignment-actions';
import { Status, Submit } from './admin-forms';
import {
  createAssignmentAction,
  deleteAssignmentAction,
  reviewSubmissionAction,
  updateAssignmentAction,
} from './assignment-actions';

type T = Dictionary['admin'];
const idle: AdminState = { status: 'idle' };

/** Create (with cohortId) or edit (with assignment) an assignment. */
export function AssignmentForm({
  area,
  t,
  lang,
  cohortId,
  assignment,
}: {
  t: T;
  area: StaffArea;
  lang: Locale;
  cohortId?: string;
  assignment?: Assignment;
}) {
  const [state, action] = useActionState(
    assignment ? updateAssignmentAction : createAssignmentAction,
    idle,
  );
  const a = t.assignments;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="area" value={area} />
      {cohortId ? <input type="hidden" name="cohortId" value={cohortId} /> : null}
      {assignment ? <input type="hidden" name="id" value={assignment.id} /> : null}
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={`${a.titleField} · ${t.common.arabic}`} required>
          {(p) => (
            <Input
              {...p}
              name="titleAr"
              dir="rtl"
              maxLength={150}
              defaultValue={assignment?.title.ar}
              required
            />
          )}
        </Field>
        <Field label={`${a.titleField} · ${t.common.english}`}>
          {(p) => (
            <Input
              {...p}
              name="titleEn"
              dir="ltr"
              maxLength={150}
              defaultValue={assignment?.title.en}
            />
          )}
        </Field>
        <Field label={`${a.instructions} · ${t.common.arabic}`}>
          {(p) => (
            <Textarea
              {...p}
              name="instructionsAr"
              dir="rtl"
              rows={4}
              maxLength={6000}
              defaultValue={assignment?.instructions.ar}
            />
          )}
        </Field>
        <Field label={`${a.instructions} · ${t.common.english}`}>
          {(p) => (
            <Textarea
              {...p}
              name="instructionsEn"
              dir="ltr"
              rows={4}
              maxLength={6000}
              defaultValue={assignment?.instructions.en}
            />
          )}
        </Field>
        <Field label={a.dueAt} hint={t.cohorts.timeHint}>
          {(p) => (
            <Input
              {...p}
              name="dueAt"
              type="datetime-local"
              defaultValue={toSaudiLocalInput(assignment?.dueAt ?? null)}
            />
          )}
        </Field>
        <Field label={a.maxScore}>
          {(p) => (
            <Input
              {...p}
              name="maxScore"
              type="number"
              min={1}
              max={100}
              defaultValue={assignment?.maxScore ?? 10}
            />
          )}
        </Field>
      </div>
      <Checkbox
        name="published"
        label={a.published}
        defaultChecked={assignment?.published ?? true}
      />
      <Status state={state} />
      <Submit label={assignment ? t.common.save : a.create} />
    </form>
  );
}

export function DeleteAssignmentForm({
  area,
  t,
  lang,
  id,
  cohortId,
}: {
  t: T;
  area: StaffArea;
  lang: Locale;
  id: string;
  cohortId: string;
}) {
  const [state, action] = useActionState(deleteAssignmentAction, idle);
  return (
    <details className="rounded-card border border-line bg-white p-4">
      <summary className="cursor-pointer font-medium text-danger">{t.assignments.delete}</summary>
      <form action={action} className="mt-3 space-y-2">
        <input type="hidden" name="lang" value={lang} />
        <input type="hidden" name="area" value={area} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="cohortId" value={cohortId} />
        <Submit label={t.pages.confirmDelete} intent="danger" />
        <Status state={state} />
      </form>
    </details>
  );
}

/** Score and feedback for one child's submission. */
export function ReviewForm({
  area,
  t,
  lang,
  assignmentId,
  maxScore,
  s,
}: {
  t: T;
  area: StaffArea;
  lang: Locale;
  assignmentId: string;
  maxScore: number;
  s: StaffSubmission;
}) {
  const [state, action] = useActionState(reviewSubmissionAction, idle);
  const a = t.assignments;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="area" value={area} />
      <input type="hidden" name="id" value={s.id} />
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <div className="grid gap-3 md:grid-cols-[10rem_1fr]">
        <Field label={a.score.replace('{max}', String(maxScore))} required>
          {(p) => (
            <Input
              {...p}
              name="score"
              type="number"
              min={0}
              max={maxScore}
              defaultValue={s.score ?? ''}
              required
            />
          )}
        </Field>
        <Field label={a.feedback}>
          {(p) => (
            <Textarea {...p} name="feedback" rows={2} maxLength={3000} defaultValue={s.feedback} />
          )}
        </Field>
      </div>
      <Status state={state} />
      <Submit label={a.review} />
    </form>
  );
}
