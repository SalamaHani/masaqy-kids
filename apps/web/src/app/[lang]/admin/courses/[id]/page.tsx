import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Course } from '@masaqy/contracts';
import { tr } from '@/lib/cms';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import { mediaOptions, programOptions } from '../../catalog-data';
import { CourseForm, DeleteCatalogForm } from '../../catalog-forms';

type Props = {
  params: Promise<{ lang: string; id: string }>;
  searchParams: Promise<{ created?: string }>;
};

/** /admin/courses/new creates; /admin/courses/<id> edits. */
export default async function AdminCourse({ params, searchParams }: Props) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const isNew = id === 'new';
  if (!isNew && !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.admin;
  const [res, media, programs, { created }] = await Promise.all([
    isNew ? null : asStaff<Course>(`/admin/catalog/courses/${id}`),
    mediaOptions(lang),
    programOptions(lang),
    searchParams,
  ]);
  if (res && !res.ok) notFound();
  const course = res?.ok ? res.data : undefined;

  return (
    <div className="space-y-5">
      <Link
        href={`/${lang}/admin/courses`}
        className="text-sm font-medium text-blue-600 hover:underline"
      >
        {t.common.back}
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-plum-700">
          {course ? tr(course.name, lang) : t.catalog.newCourse}
        </h1>
        {course?.published ? (
          <Link
            href={`/${lang}/courses/${course.slug}`}
            className="text-sm font-medium text-blue-600 hover:underline"
          >
            {t.catalog.view}
          </Link>
        ) : null}
      </div>
      {created ? (
        <p role="status" className="rounded-xl bg-success-bg px-3 py-2 text-sm text-success">
          {t.catalog.created}
        </p>
      ) : null}
      <div className="rounded-card border border-line bg-white p-5">
        <CourseForm
          key={course?.id ?? 'new'}
          t={t}
          c={dict.catalog}
          lang={lang}
          course={course}
          programs={programs}
          media={media}
        />
      </div>
      {course ? (
        <Link
          href={`/${lang}/admin/cohorts?courseId=${course.id}`}
          className="inline-block font-medium text-blue-600 hover:underline"
        >
          {t.cohorts.cohortsOfCourse}
        </Link>
      ) : null}
      {course ? (
        <Link
          href={`/${lang}/admin/courses/${course.id}/lessons`}
          className="ms-4 inline-block font-medium text-blue-600 hover:underline"
        >
          {t.lessons.manage}
        </Link>
      ) : null}
      {course ? (
        <DeleteCatalogForm
          t={t}
          lang={lang}
          kind="courses"
          id={course.id}
          label={t.catalog.deleteCourse}
        />
      ) : null}
    </div>
  );
}
