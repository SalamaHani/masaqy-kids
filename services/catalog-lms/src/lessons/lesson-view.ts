import type { Localized } from '@masaqy/contracts';
import type { CourseModule, Lesson, LessonFile, Prisma } from '../../generated/prisma';

export const L = (ar: string, en: string): Localized => ({ ar, en });

export function fileInfo(f: LessonFile) {
  return { id: f.id, name: f.name, mime: f.mime, size: f.size };
}

export function lessonSummary(l: Lesson) {
  return {
    id: l.id,
    type: l.type,
    title: L(l.titleAr, l.titleEn),
    durationMinutes: l.durationMinutes,
    position: l.position,
    published: l.published,
  };
}

export function lessonView(l: Lesson & { file: LessonFile | null }) {
  return {
    ...lessonSummary(l),
    moduleId: l.moduleId,
    body: L(l.bodyAr, l.bodyEn),
    file: l.file ? fileInfo(l.file) : null,
    liveUrl: l.liveUrl,
    liveAt: l.liveAt ? l.liveAt.toISOString() : null,
  };
}

export function moduleView(m: CourseModule & { lessons: Lesson[] }) {
  return {
    id: m.id,
    title: L(m.titleAr, m.titleEn),
    summary: L(m.summaryAr, m.summaryEn),
    position: m.position,
    lessons: m.lessons.map(lessonSummary),
  };
}

/** Modules and lessons in teaching order. */
export const outlineInclude = (onlyPublished: boolean) =>
  ({
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    include: {
      lessons: {
        where: onlyPublished ? { published: true } : {},
        orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      },
    },
  }) satisfies Prisma.CourseModuleFindManyArgs;
