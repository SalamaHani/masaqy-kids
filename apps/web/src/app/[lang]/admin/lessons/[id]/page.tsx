import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { CourseModule, Lesson, LessonFileInfo, Localized } from '@masaqy/contracts';
import { tr } from '@/lib/cms';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import { DeleteLessonForm, LessonForm } from '../../lesson-forms';
import { QuizEditor, type QuizInput } from '../../quiz-editor';

type Props = {
  params: Promise<{ lang: string; id: string }>;
  searchParams: Promise<{ moduleId?: string; courseId?: string; created?: string }>;
};
const UUID = /^[0-9a-f-]{36}$/;

/** /admin/lessons/new?moduleId=… creates; /admin/lessons/<id> edits. */
export default async function AdminLesson({ params, searchParams }: Props) {
  const { lang, id } = await params;
  const sp = await searchParams;
  if (!isLocale(lang)) notFound();
  const isNew = id === 'new';
  if (!isNew && !UUID.test(id)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.admin;

  const lessonRes = isNew
    ? null
    : await asStaff<Lesson & { courseId: string }>(`/admin/catalog/lessons/${id}`);
  if (lessonRes && !lessonRes.ok) notFound();
  const lesson = lessonRes?.ok ? lessonRes.data : undefined;

  // a new lesson arrives with ?moduleId=…&courseId=…; the outline below proves they belong together
  const courseId =
    lesson?.courseId ?? (sp.courseId && UUID.test(sp.courseId) ? sp.courseId : undefined);
  const moduleId =
    lesson?.moduleId ?? (sp.moduleId && UUID.test(sp.moduleId) ? sp.moduleId : undefined);
  if (!moduleId) notFound();
  if (!courseId) notFound();

  const [outline, files] = await Promise.all([
    asStaff<{ course: { name: Localized }; modules: CourseModule[] }>(
      `/admin/catalog/courses/${courseId}/outline`,
    ),
    asStaff<LessonFileInfo[]>('/admin/catalog/lesson-files'),
  ]);
  if (!outline.ok || !outline.data.modules.some((m) => m.id === moduleId)) notFound();
  const modules = outline.data.modules.map((m) => ({ id: m.id, label: tr(m.title, lang) }));
  const fileList = files.ok ? files.data : [];
  const quizRes =
    lesson?.type === 'QUIZ'
      ? await asStaff<QuizInput>(`/admin/catalog/lessons/${lesson.id}/quiz`)
      : null;
  const quiz = quizRes?.ok ? quizRes.data : null;
  // keep the lesson's own file in the list even if it is older than the recent ones
  if (lesson?.file && !fileList.some((f) => f.id === lesson.file!.id))
    fileList.unshift(lesson.file);

  return (
    <div className="space-y-5">
      <Link
        href={`/${lang}/admin/courses/${courseId}/lessons`}
        className="text-sm font-medium text-blue-600 hover:underline"
      >
        {t.lessons.back}
      </Link>
      <div>
        <p className="text-ink-muted">{tr(outline.data.course.name, lang)}</p>
        <h1 className="text-2xl font-bold text-plum-700">
          {lesson ? tr(lesson.title, lang) : t.lessons.newLesson}
        </h1>
      </div>
      {sp.created ? (
        <p role="status" className="rounded-xl bg-success-bg px-3 py-2 text-sm text-success">
          {t.lessons.created}
        </p>
      ) : null}
      <div className="rounded-card border border-line bg-white p-5">
        <LessonForm
          key={lesson?.id ?? 'new'}
          t={t}
          types={dict.lessonTypes}
          lang={lang}
          courseId={courseId}
          moduleId={moduleId}
          modules={modules}
          lesson={lesson}
          files={fileList}
        />
      </div>
      {lesson?.type === 'QUIZ' && quiz ? (
        <section
          aria-labelledby="quiz-title"
          className="space-y-3 rounded-card border border-line bg-white p-5"
        >
          <h2 id="quiz-title" className="text-xl font-bold text-plum-700">
            {t.quiz.title}
          </h2>
          {lesson.published ? null : <p className="text-sm text-ink-muted">{t.quiz.publishHint}</p>}
          <QuizEditor
            key={lesson.id}
            t={t}
            lang={lang}
            lessonId={lesson.id}
            initial={quiz}
            images={fileList.filter((f) => f.mime.startsWith('image/'))}
          />
        </section>
      ) : null}
      {lesson ? <DeleteLessonForm t={t} lang={lang} courseId={courseId} id={lesson.id} /> : null}
    </div>
  );
}
