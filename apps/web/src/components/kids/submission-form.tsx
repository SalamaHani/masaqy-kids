'use client';

import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useState } from 'react';
import { FileText, Paperclip, X } from 'lucide-react';
import { SUBMISSION_MAX_FILES, type SubmissionFileInfo } from '@masaqy/contracts';
import { Button, cn, Textarea } from '@masaqy/ui';
import { submitAssignmentAction, type SubmitState } from '@/app/[lang]/kids/learn/actions';
import type { Dictionary } from '@/lib/i18n';

type T = Dictionary['kids']['assignments'];

/**
 * Hand in an assignment: some words and up to three photos or PDFs. Files go up as soon as they
 * are chosen (through our own route, never straight to storage); "hand it in" sends the text and
 * the chosen files together.
 */
export function SubmissionForm({
  assignmentId,
  t,
  initialText,
  initialFiles,
  resubmit,
}: {
  assignmentId: string;
  t: T;
  initialText: string;
  initialFiles: SubmissionFileInfo[];
  resubmit: boolean;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState<SubmitState, FormData>(submitAssignmentAction, {
    status: 'idle',
  });
  const [text, setText] = useState(initialText);
  const [files, setFiles] = useState(initialFiles);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (state.status === 'sent') router.refresh();
  }, [state, router]);

  async function upload(file: File) {
    setUploading(true);
    setUploadError(null);
    const body = new FormData();
    body.append('file', file);
    try {
      const res = await fetch('/api/learn/submission-files', { method: 'POST', body });
      const json = (await res.json()) as SubmissionFileInfo & {
        detail?: string;
        errors?: string[];
      };
      if (!res.ok) setUploadError(json.errors?.join(' ') ?? json.detail ?? t.files);
      else setFiles((xs) => [...xs, json]);
    } catch {
      setUploadError(t.files);
    } finally {
      setUploading(false);
    }
  }

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="assignmentId" value={assignmentId} />
      {files.map((f) => (
        <input key={f.id} type="hidden" name="fileIds" value={f.id} />
      ))}
      <label className="block">
        <span className="mb-2 block text-lg font-semibold">{t.text}</span>
        <Textarea
          name="text"
          rows={5}
          maxLength={6000}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>

      <div className="space-y-3">
        <p className="font-semibold">{t.files}</p>
        {files.length ? (
          <ul className="flex flex-wrap gap-3">
            {files.map((f) => (
              <li
                key={f.id}
                className="flex items-center gap-2 rounded-2xl bg-white p-2 pe-3 ring-1 ring-line"
              >
                {f.mime.startsWith('image/') ? (
                  <img
                    src={`/api/learn/submission-files/${f.id}`}
                    alt=""
                    className="size-14 rounded-xl object-cover"
                  />
                ) : (
                  <span className="grid size-14 place-items-center rounded-xl bg-lilac-100 text-plum-600">
                    <FileText aria-hidden="true" className="size-7" />
                  </span>
                )}
                <span className="max-w-40 truncate">{f.name}</span>
                <button
                  type="button"
                  onClick={() => setFiles((xs) => xs.filter((x) => x.id !== f.id))}
                  aria-label={`${t.remove}: ${f.name}`}
                  className="grid size-9 place-items-center rounded-full text-ink-soft hover:bg-danger-bg hover:text-danger"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {files.length < SUBMISSION_MAX_FILES ? (
          <label
            className={cn(
              'inline-flex cursor-pointer items-center gap-2 rounded-full bg-lilac-100 px-5 py-3 font-semibold text-plum-700 hover:bg-plum-100',
              uploading && 'opacity-60',
            )}
          >
            <Paperclip aria-hidden="true" className="size-5" />
            {uploading ? t.uploading : t.upload}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              className="sr-only"
              disabled={uploading}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void upload(f);
              }}
            />
          </label>
        ) : null}
        {uploadError ? (
          <p role="alert" className="text-danger">
            {uploadError}
          </p>
        ) : null}
      </div>

      {state.status === 'sent' ? (
        <p
          role="status"
          className="rounded-2xl bg-success-bg p-4 text-lg font-semibold text-success"
        >
          {t.sent}
        </p>
      ) : state.status === 'locked' ? (
        <p role="alert" className="rounded-2xl bg-warning-bg p-4 text-warning">
          {t.reviewedLocked}
        </p>
      ) : null}

      <Button
        type="submit"
        size="lg"
        disabled={pending || uploading || (!text.trim() && !files.length)}
      >
        {resubmit ? t.resend : t.send}
      </Button>
    </form>
  );
}
