'use client';

import { useActionState } from 'react';
import { Award } from 'lucide-react';
import { Button, cn } from '@masaqy/ui';
import { issueCertificatesAction, type AttendanceState } from '@/app/[lang]/trainer/actions';
import type { Locale } from '@/lib/i18n';

/** One button that issues certificates to the given children of a group. */
export function IssueCertificates({
  lang,
  cohortId,
  enrollmentIds,
  label,
  size = 'sm',
}: {
  lang: Locale;
  cohortId: string;
  enrollmentIds: string[];
  label: string;
  size?: 'sm' | 'md';
}) {
  const [state, action, pending] = useActionState<AttendanceState, FormData>(
    issueCertificatesAction,
    { status: 'idle' },
  );
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="cohortId" value={cohortId} />
      {enrollmentIds.map((id) => (
        <input key={id} type="hidden" name="enrollmentId" value={id} />
      ))}
      <Button type="submit" size={size} disabled={pending} className="gap-2">
        <Award aria-hidden="true" className="size-4" />
        {label}
      </Button>
      {state.status !== 'idle' ? (
        <p
          role={state.status === 'error' ? 'alert' : 'status'}
          className={cn('text-sm', state.status === 'error' ? 'text-danger' : 'text-success')}
        >
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
