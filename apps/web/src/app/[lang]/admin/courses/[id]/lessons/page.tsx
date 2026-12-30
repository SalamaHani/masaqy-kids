import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { CourseModule, Localized } from '@masaqy/contracts';
import { Badge, buttonVariants } from '@masaqy/ui';
import { tr } from '@/lib/cms';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import { moveAction } from '../../../lesson-actions';
import { DeleteModuleForm, ModuleForm } from '../../../lesson-forms';

type Props = { params: Promise<{ lang: string; id: string }> };

function Move({
  lang,
  courseId,
  id,
  kind,
  label,
  dir,
  disabled,
}: {
  lang: string;
  courseId: string;
  id: string;
  kind: 'module' | 'lesson';
  label: string;
  dir: 'up' | 'down';
  disabled: boolean;
}) {
  return (
    <form action={moveAction}>
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="courseId" value={courseId} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="dir" value={dir} />
      <button
        type="submit"
        disabled={disabled}
        aria-label={label}
        title={label}
        className="rounded-lg px-2 py-1 text-ink-soft hover:bg-paper disabled:opacity-30"
      >
        {dir === 'up' ? '↑' : '↓'}
      </button>
    </form>
  );
}

/** Course outline editor: modules in order, each with its lessons. */
export default async function CourseLessons({ params }: Props) {
  const { lang, id } = await params;
  if (!isLocale(lang) || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.admin;
  const l = t.lessons;
  const res = await asStaff<{
    course: { id: string; slug: string; name: Localized };
    modules: CourseModule[];
  }>(`/admin/catalog/courses/${id}/outline`);
  if (!res.ok) return res.status === 403 ? <p role="alert">{t.common.noPermission}</p> : notFound();
  const { course, modules } = res.data;

  return (
    <div className="space-y-5">
      <Link
        href={`/${lang}/admin/courses/${id}`}
        className="text-sm font-medium text-blue-600 hover:underline"
      >
        {t.common.back}
      </Link>
      <h1 className="text-2xl font-bold text-plum-700">
        {l.title}: {tr(course.name, lang)}
      </h1>

      {modules.length ? null : <p className="text-ink-muted">{l.noModules}</p>}
      {modules.map((m, mi) => (
        <section
          key={m.id}
          aria-labelledby={`m-${m.id}`}
          className="space-y-3 rounded-card border border-line bg-white p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id={`m-${m.id}`} className="text-lg font-bold">
              {mi + 1}. {tr(m.title, lang)}
            </h2>
            <div className="flex items-center gap-1">
              <Move
                lang={lang}
                courseId={id}
                id={m.id}
                kind="module"
                dir="up"
                label={l.up}
                disabled={mi === 0}
              />
              <Move
                lang={lang}
                courseId={id}
                id={m.id}
                kind="module"
                dir="down"
                label={l.down}
                disabled={mi === modules.length - 1}
              />
            </div>
          </div>
          {m.lessons.length ? (
            <ol className="divide-y divide-line rounded-xl border border-line">
              {m.lessons.map((x, li) => (
                <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                  <Link
                    href={`/${lang}/admin/lessons/${x.id}`}
                    className="font-medium text-blue-700 hover:underline"
                  >
                    {tr(x.title, lang)}
                  </Link>
                  <span className="flex flex-wrap items-center gap-2">
                    <Badge tone="sky">{dict.lessonTypes[x.type]}</Badge>
                    <Badge tone={x.published ? 'success' : 'warning'}>
                      {x.published ? t.common.published : t.common.draft}
                    </Badge>
                    <Move
                      lang={lang}
                      courseId={id}
                      id={x.id}
                      kind="lesson"
                      dir="up"
                      label={l.up}
                      disabled={li === 0}
                    />
                    <Move
                      lang={lang}
                      courseId={id}
                      id={x.id}
                      kind="lesson"
                      dir="down"
                      label={l.down}
                      disabled={li === m.lessons.length - 1}
                    />
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-ink-muted">{l.emptyModule}</p>
          )}
          <Link
            href={`/${lang}/admin/lessons/new?moduleId=${m.id}&courseId=${id}`}
            className={buttonVariants({ size: 'sm', intent: 'soft' })}
          >
            {l.newLesson}
          </Link>
          <details className="rounded-xl bg-paper p-3">
            <summary className="cursor-pointer text-sm font-medium">{l.saveModule}</summary>
            <div className="mt-3 space-y-4">
              <ModuleForm t={t} lang={lang} courseId={id} module={m} />
              <DeleteModuleForm t={t} lang={lang} courseId={id} id={m.id} />
            </div>
          </details>
        </section>
      ))}

      <section
        aria-labelledby="new-module"
        className="rounded-card border border-line bg-white p-5"
      >
        <h2 id="new-module" className="mb-3 text-lg font-bold">
          {l.newModule}
        </h2>
        <ModuleForm t={t} lang={lang} courseId={id} />
      </section>
    </div>
  );
}
