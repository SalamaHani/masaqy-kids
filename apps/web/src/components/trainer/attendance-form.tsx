'use client';

import { useActionState, useState } from 'react';
import { ATTENDANCE_STATUSES, type AttendanceRow, type AttendanceStatus } from '@masaqy/contracts';
import { Button, cn, Input } from '@masaqy/ui';
import { saveAttendanceAction, type AttendanceState } from '@/app/[lang]/trainer/actions';
import type { Dictionary, Locale } from '@/lib/i18n';

type T = Dictionary['trainer']['attendance'];

const TONE: Record<AttendanceStatus, string> = {
  PRESENT: 'peer-checked:bg-success peer-checked:text-white peer-checked:ring-success',
  LATE: 'peer-checked:bg-sun-400 peer-checked:text-ink peer-checked:ring-sun-400',
  ABSENT: 'peer-checked:bg-danger peer-checked:text-white peer-checked:ring-danger',
  EXCUSED: 'peer-checked:bg-sky-500 peer-checked:text-white peer-checked:ring-sky-500',
};

/** One row per child: four big status buttons (radio group) and an optional note. */
export function AttendanceForm({
  t,
  lang,
  sessionId,
  cohortId,
  rows,
}: {
  t: T;
  lang: Locale;
  sessionId: string;
  cohortId: string;
  rows: AttendanceRow[];
}) {
  const [state, action, pending] = useActionState<AttendanceState, FormData>(saveAttendanceAction, {
    status: 'idle',
  });
  const [marks, setMarks] = useState<Record<string, AttendanceStatus | null>>(
    Object.fromEntries(rows.map((r) => [r.enrollmentId, r.status])),
  );

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="sessionId" value={sessionId} />
      <input type="hidden" name="cohortId" value={cohortId} />
      <Button
        type="button"
        intent="soft"
        size="sm"
        onClick={() =>
          setMarks((m) =>
            Object.fromEntries(Object.entries(m).map(([id, s]) => [id, s ?? 'PRESENT'])),
          )
        }
      >
        {t.allPresent}
      </Button>
      <ul className="space-y-3">
        {rows.map((r) => (
          <li key={r.enrollmentId} className="space-y-3 rounded-xl border border-line bg-white p-4">
            <input type="hidden" name="enrollmentId" value={r.enrollmentId} />
            <fieldset className="flex flex-wrap items-center justify-between gap-3">
              <legend className="sr-only">{r.childName}</legend>
              <span aria-hidden="true" className="text-lg font-semibold">
                {r.childName}
              </span>
              <span className="flex flex-wrap gap-2">
                {ATTENDANCE_STATUSES.map((s) => (
                  <label key={s} className="cursor-pointer">
                    <input
                      type="radio"
                      name={`status-${r.enrollmentId}`}
                      value={s}
                      checked={marks[r.enrollmentId] === s}
                      onChange={() => setMarks((m) => ({ ...m, [r.enrollmentId]: s }))}
                      className="peer sr-only"
                    />
                    <span
                      className={cn(
                        'block rounded-full px-4 py-2 text-sm font-semibold ring-1 ring-line peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600',
                        TONE[s],
                      )}
                    >
                      {t.statuses[s]}
                    </span>
                  </label>
                ))}
              </span>
            </fieldset>
            <label className="block">
              <span className="sr-only">{t.note.replace('{name}', r.childName)}</span>
              <Input
                name={`note-${r.enrollmentId}`}
                defaultValue={r.note}
                maxLength={300}
                placeholder={t.note.replace('{name}', r.childName)}
              />
            </label>
          </li>
        ))}
      </ul>
      {state.status !== 'idle' ? (
        <p
          role={state.status === 'error' ? 'alert' : 'status'}
          className={cn(
            'rounded-xl px-3 py-2',
            state.status === 'error' ? 'bg-danger-bg text-danger' : 'bg-success-bg text-success',
          )}
        >
          {state.message}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending}>
        {t.save}
      </Button>
    </form>
  );
}
