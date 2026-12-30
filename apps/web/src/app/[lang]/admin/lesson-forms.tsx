'use client';

import { useActionState, useState } from 'react';
import {
  AUTHORABLE_LESSON_TYPES,
  type AuthorableLessonType,
  type Lesson,
  type LessonFileInfo,
  type Localized,
} from '@masaqy/contracts';
import { Button, Checkbox, Field, Input, Select } from '@masaqy/ui';
import { fromSaudiLocalInput, toSaudiLocalInput } from '@/lib/datetime';
import type { Dictionary, Locale } from '@/lib/i18n';
import type { AdminState } from './actions';
import { LocalizedInput, Status, Submit } from './admin-forms';
import {
  cancelEnrollmentAction,
  deleteLessonAction,
  deleteModuleAction,
  enrollChildAction,
  saveLessonAction,
  saveModuleAction,
} from './lesson-actions';

type T = Dictionary['admin'];
const idle: AdminState = { status: 'idle' };
const empty: Localized = { ar: '', en: '' };

function Hidden(props: Record<string, string | undefined>) {
  return (
    <>
      {Object.entries(props).map(([k, v]) =>
        v ? <input key={k} type="hidden" name={k} value={v} /> : null,
      )}
    </>
  );
}

// ---------- modules ----------

export function ModuleForm({
  t,
  lang,
  courseId,
  module,
}: {
  t: T;
  lang: Locale;
  courseId: string;
  module?: { id: string; title: Localized; summary: Localized };
}) {
  const [state, action] = useActionState(saveModuleAction, idle);
  const l = t.lessons;
  return (
    <form action={action} className="space-y-3">
      <Hidden lang={lang} courseId={courseId} id={module?.id} />
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={`${l.moduleTitle} · ${t.common.arabic}`} required>
          {(p) => (
            <Input
              {...p}
              name="titleAr"
              dir="rtl"
              maxLength={150}
              defaultValue={module?.title.ar}
              required
            />
          )}
        </Field>
        <Field label={`${l.moduleTitle} · ${t.common.english}`}>
          {(p) => (
            <Input
              {...p}
              name="titleEn"
              dir="ltr"
              maxLength={150}
              defaultValue={module?.title.en}
            />
          )}
        </Field>
        <Field label={`${l.moduleSummary} · ${t.common.arabic}`}>
          {(p) => (
            <Input
              {...p}
              name="summaryAr"
              dir="rtl"
              maxLength={600}
              defaultValue={module?.summary.ar}
            />
          )}
        </Field>
        <Field label={`${l.moduleSummary} · ${t.common.english}`}>
          {(p) => (
            <Input
              {...p}
              name="summaryEn"
              dir="ltr"
              maxLength={600}
              defaultValue={module?.summary.en}
            />
          )}
        </Field>
      </div>
      <Status state={state} />
      <Submit label={module ? l.saveModule : l.addModule} />
    </form>
  );
}

export function DeleteModuleForm({
  t,
  lang,
  courseId,
  id,
}: {
  t: T;
  lang: Locale;
  courseId: string;
  id: string;
}) {
  const [state, action] = useActionState(deleteModuleAction, idle);
  return (
    <form action={action} className="space-y-2">
      <Hidden lang={lang} courseId={courseId} id={id} />
      <Submit label={t.lessons.deleteModule} intent="danger" />
      <Status state={state} />
    </form>
  );
}

// ---------- lessons ----------

/** Upload goes to our own route handler (too big for a server action), then the file is selected. */
function FilePicker({
  t,
  value,
  onChange,
  files,
}: {
  t: T;
  value: string | null;
  onChange: (id: string | null) => void;
  files: LessonFileInfo[];
}) {
  const l = t.lessons;
  const [list, setList] = useState(files);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setMessage(null);
    const body = new FormData();
    body.append('file', file);
    try {
      const res = await fetch('/api/admin/lesson-files', { method: 'POST', body });
      const json = (await res.json()) as LessonFileInfo & { detail?: string; errors?: string[] };
      if (!res.ok) {
        setMessage({ ok: false, text: json.errors?.join(' ') ?? json.detail ?? t.common.error });
        return;
      }
      setList((xs) => [json, ...xs]);
      onChange(json.id);
      setMessage({ ok: true, text: l.uploaded });
    } catch {
      setMessage({ ok: false, text: t.common.error });
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset className="min-w-0 space-y-3 rounded-xl border border-line p-3">
      <legend className="px-1 text-sm font-semibold">{l.file}</legend>
      <Field label={l.chooseFile}>
        {(p) => (
          <Select {...p} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
            <option value="">{l.noFile}</option>
            {list.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({Math.max(1, Math.round(f.size / 1024))} KB)
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={l.upload} hint={l.uploadHint}>
        {(p) => (
          <Input
            {...p}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp,.mp4,.webm,.mp3"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void upload(f);
            }}
          />
        )}
      </Field>
      {busy ? (
        <p role="status" className="text-sm text-ink-muted">
          {l.uploading}
        </p>
      ) : null}
      {message ? (
        <p
          role={message.ok ? 'status' : 'alert'}
          className={message.ok ? 'text-sm text-success' : 'text-sm text-danger'}
        >
          {message.text}
        </p>
      ) : null}
      {value ? (
        <a
          href={`/api/admin/lesson-files/${value}`}
          target="_blank"
          rel="noopener"
          className="text-sm font-medium text-blue-600 hover:underline"
        >
          {l.preview}
        </a>
      ) : null}
    </fieldset>
  );
}

export function LessonForm({
  t,
  types,
  lang,
  courseId,
  moduleId,
  modules,
  lesson,
  files,
}: {
  t: T;
  types: Record<string, string>;
  lang: Locale;
  courseId: string;
  moduleId: string;
  modules: { id: string; label: string }[];
  lesson?: Lesson;
  files: LessonFileInfo[];
}) {
  const [state, action] = useActionState(saveLessonAction, idle);
  const l = t.lessons;
  const [type, setType] = useState<AuthorableLessonType>(
    (AUTHORABLE_LESSON_TYPES as readonly string[]).includes(lesson?.type ?? '')
      ? (lesson!.type as AuthorableLessonType)
      : 'TEXT',
  );
  const [module, setModule] = useState(lesson?.moduleId ?? moduleId);
  const [title, setTitle] = useState<Localized>(lesson?.title ?? { ...empty });
  const [body, setBody] = useState<Localized>(lesson?.body ?? { ...empty });
  const [fileId, setFileId] = useState<string | null>(lesson?.file?.id ?? null);
  const [liveUrl, setLiveUrl] = useState(lesson?.liveUrl ?? '');
  const [liveAt, setLiveAt] = useState(toSaudiLocalInput(lesson?.liveAt ?? null));
  const [duration, setDuration] = useState(
    lesson?.durationMinutes ? String(lesson.durationMinutes) : '',
  );
  const [published, setPublished] = useState(lesson?.published ?? false);

  const media = type === 'VIDEO' || type === 'FILE';
  const payload = {
    type,
    title,
    body,
    fileId: media ? fileId : null,
    liveUrl: type === 'LIVE' ? liveUrl || null : null,
    liveAt: type === 'LIVE' ? fromSaudiLocalInput(liveAt) : null,
    durationMinutes: duration ? Number(duration) : null,
    published,
  };

  return (
    <form action={action} className="space-y-5">
      <Hidden lang={lang} courseId={courseId} moduleId={module} id={lesson?.id} />
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={l.lessonType} hint={l.typeHint}>
          {(p) => (
            <Select
              {...p}
              value={type}
              onChange={(e) => setType(e.target.value as AuthorableLessonType)}
            >
              {AUTHORABLE_LESSON_TYPES.map((x) => (
                <option key={x} value={x}>
                  {types[x]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {lesson ? (
          <Field label={l.module}>
            {(p) => (
              <Select {...p} value={module} onChange={(e) => setModule(e.target.value)}>
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : null}
      </div>
      <LocalizedInput t={t} label={l.lessonTitle} value={title} onChange={setTitle} />
      <LocalizedInput
        t={t}
        label={type === 'TEXT' ? l.body : l.instructions}
        hint={l.bodyHint}
        value={body}
        onChange={setBody}
        multiline
      />
      {media ? <FilePicker t={t} value={fileId} onChange={setFileId} files={files} /> : null}
      {type === 'LIVE' ? (
        <div className="grid gap-3 md:grid-cols-2">
          <Field label={l.liveUrl} hint={l.liveUrlHint} required>
            {(p) => (
              <Input
                {...p}
                dir="ltr"
                type="url"
                value={liveUrl}
                onChange={(e) => setLiveUrl(e.target.value)}
              />
            )}
          </Field>
          <Field label={l.liveAt} hint={t.cohorts.timeHint}>
            {(p) => (
              <Input
                {...p}
                type="datetime-local"
                value={liveAt}
                onChange={(e) => setLiveAt(e.target.value)}
              />
            )}
          </Field>
        </div>
      ) : null}
      <div className="w-48">
        <Field label={l.duration}>
          {(p) => (
            <Input
              {...p}
              type="number"
              min={1}
              max={600}
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
            />
          )}
        </Field>
      </div>
      <Checkbox
        label={l.published}
        checked={published}
        onChange={(e) => setPublished(e.target.checked)}
      />
      <Status state={state} />
      <Submit label={t.common.save} />
    </form>
  );
}

export function DeleteLessonForm({
  t,
  lang,
  courseId,
  id,
}: {
  t: T;
  lang: Locale;
  courseId: string;
  id: string;
}) {
  const [state, action] = useActionState(deleteLessonAction, idle);
  return (
    <details className="rounded-card border border-line bg-white p-4">
      <summary className="cursor-pointer font-medium text-danger">{t.lessons.deleteLesson}</summary>
      <form action={action} className="mt-3 space-y-2">
        <Hidden lang={lang} courseId={courseId} id={id} />
        <Submit label={t.pages.confirmDelete} intent="danger" />
        <Status state={state} />
      </form>
    </details>
  );
}

// ---------- enrollments ----------

export function EnrollChildForm({
  t,
  lang,
  cohortId,
  parentId,
  children,
}: {
  t: T;
  lang: Locale;
  cohortId: string;
  parentId: string;
  children: { id: string; label: string }[];
}) {
  const [state, action] = useActionState(enrollChildAction, idle);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <Hidden lang={lang} cohortId={cohortId} parentId={parentId} />
      <Field label={t.enrollments.child} className="min-w-56">
        {(p) => (
          <Select {...p} name="childId" required>
            {children.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Submit label={t.enrollments.enroll} />
      <div className="basis-full">
        <Status state={state} />
      </div>
    </form>
  );
}

export function CancelEnrollmentForm({
  t,
  lang,
  cohortId,
  id,
}: {
  t: T;
  lang: Locale;
  cohortId: string;
  id: string;
}) {
  const [state, action] = useActionState(cancelEnrollmentAction, idle);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <Hidden lang={lang} cohortId={cohortId} id={id} />
      <Button type="submit" size="sm" intent="ghost">
        {t.enrollments.cancel}
      </Button>
      <Status state={state} />
    </form>
  );
}
