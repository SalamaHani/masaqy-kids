import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  computeAchievements,
  percent,
  saudiDay,
  streaks,
  type CompletionEvent,
} from '@masaqy/contracts';
import type { Cohort, Course, Enrollment, Program } from '../../generated/prisma';
import { PrismaService } from '../common';
import { L, lessonSummary, outlineInclude } from './lesson-view';
import { ContentService } from './content.service';

type EnrollmentWithCourse = Enrollment & {
  cohort: Cohort & { course: Course & { program: Program } };
};

/**
 * The child's side of learning (ADR 0011). Every call is scoped to the signed-in child
 * (token sub). A lesson is reachable only through an ACTIVE or COMPLETED enrollment in its
 * course, and only when it is published. Opening a lesson starts it; "done" completes it.
 */
@Injectable()
export class LearnService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly content: ContentService,
  ) {}

  private enrollments(childId: string) {
    return this.prisma.enrollment.findMany({
      where: { childId, status: { in: ['ACTIVE', 'COMPLETED'] }, cohort: { status: 'ACTIVE' } },
      include: { cohort: { include: { course: { include: { program: true } } } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Published lessons of a course in teaching order. */
  private async lessonsInOrder(courseId: string) {
    const modules = await this.prisma.courseModule.findMany({
      where: { courseId },
      ...outlineInclude(true),
    });
    return { modules, lessons: modules.flatMap((m) => m.lessons) };
  }

  private async summary(e: EnrollmentWithCourse) {
    const { lessons } = await this.lessonsInOrder(e.cohort.courseId);
    const done = await this.prisma.lessonProgress.findMany({
      where: {
        enrollmentId: e.id,
        status: 'COMPLETED',
        lessonId: { in: lessons.map((l) => l.id) },
      },
      select: { lessonId: true },
    });
    const doneSet = new Set(done.map((d) => d.lessonId));
    const course = e.cohort.course;
    return {
      enrollmentId: e.id,
      course: {
        slug: course.slug,
        name: L(course.nameAr, course.nameEn),
        field: course.program.field,
      },
      startsAt: e.cohort.startsAt?.toISOString() ?? null,
      endsAt: e.cohort.endsAt?.toISOString() ?? null,
      totalLessons: lessons.length,
      completedLessons: doneSet.size,
      progressPercent: percent(doneSet.size, lessons.length),
      nextLessonId: lessons.find((l) => !doneSet.has(l.id))?.id ?? null,
      doneSet,
    };
  }

  async courses(childId: string) {
    const rows = await this.enrollments(childId);
    // one card per course, the newest enrollment wins
    const seen = new Set<string>();
    const out = [];
    for (const e of rows) {
      if (seen.has(e.cohort.courseId)) continue;
      seen.add(e.cohort.courseId);
      const { doneSet: _, ...card } = await this.summary(e);
      out.push(card);
    }
    return out;
  }

  private async enrollmentForCourse(childId: string, where: { slug?: string; id?: string }) {
    const rows = await this.enrollments(childId);
    const e = rows.find((r) =>
      where.slug ? r.cohort.course.slug === where.slug : r.cohort.courseId === where.id,
    );
    // same answer for "no such course" and "not yours": nothing to learn about other courses
    if (!e) throw new NotFoundException('Course not found.');
    return e;
  }

  async outline(childId: string, slug: string) {
    const e = await this.enrollmentForCourse(childId, { slug });
    const { doneSet, ...card } = await this.summary(e);
    const { modules } = await this.lessonsInOrder(e.cohort.courseId);
    const progress = await this.prisma.lessonProgress.findMany({ where: { enrollmentId: e.id } });
    const status = new Map(progress.map((p) => [p.lessonId, p.status]));
    return {
      ...card,
      modules: modules.map((m) => ({
        id: m.id,
        title: L(m.titleAr, m.titleEn),
        summary: L(m.summaryAr, m.summaryEn),
        position: m.position,
        lessons: m.lessons.map((l) => {
          const { published: _, ...s } = lessonSummary(l);
          return { ...s, status: doneSet.has(l.id) ? 'COMPLETED' : (status.get(l.id) ?? null) };
        }),
      })),
    };
  }

  /** Finds the lesson and the child's enrollment in its course, or 404 (also used by quizzes). */
  async access(childId: string, lessonId: string) {
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, published: true },
      include: { file: true, module: true },
    });
    if (!lesson) throw new NotFoundException('Lesson not found.');
    const enrollment = await this.enrollmentForCourse(childId, {
      id: lesson.module.courseId,
    }).catch(() => {
      throw new NotFoundException('Lesson not found.');
    });
    return { lesson, enrollment };
  }

  async lesson(childId: string, lessonId: string) {
    const { lesson, enrollment } = await this.access(childId, lessonId);
    // opening a lesson starts it; status only ever moves forward
    const p = await this.prisma.lessonProgress.upsert({
      where: { enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId } },
      create: { enrollmentId: enrollment.id, lessonId, status: 'IN_PROGRESS' },
      update: {},
    });
    const { lessons } = await this.lessonsInOrder(lesson.module.courseId);
    const i = lessons.findIndex((l) => l.id === lessonId);
    return {
      id: lesson.id,
      type: lesson.type,
      title: L(lesson.titleAr, lesson.titleEn),
      durationMinutes: lesson.durationMinutes,
      position: lesson.position,
      body: L(lesson.bodyAr, lesson.bodyEn),
      file: lesson.file
        ? {
            id: lesson.file.id,
            name: lesson.file.name,
            mime: lesson.file.mime,
            size: lesson.file.size,
          }
        : null,
      liveUrl: lesson.liveUrl,
      liveAt: lesson.liveAt?.toISOString() ?? null,
      courseSlug: enrollment.cohort.course.slug,
      module: { id: lesson.module.id, title: L(lesson.module.titleAr, lesson.module.titleEn) },
      status: p.status,
      positionSec: p.positionSec,
      previousLessonId: i > 0 ? lessons[i - 1]!.id : null,
      nextLessonId: i >= 0 && i < lessons.length - 1 ? lessons[i + 1]!.id : null,
    };
  }

  async complete(childId: string, lessonId: string) {
    const { lesson, enrollment } = await this.access(childId, lessonId);
    if (enrollment.status !== 'ACTIVE') throw new ForbiddenException('This course is finished.');
    // a quiz lesson is completed by passing the quiz, not by a button
    if (lesson.type === 'QUIZ') throw new ConflictException('Pass the quiz to finish this lesson.');
    // the first completion time is kept: achievements are dated by it
    const now = new Date();
    const key = { enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId } };
    const existing = await this.prisma.lessonProgress.findUnique({ where: key });
    if (existing?.status !== 'COMPLETED') {
      await this.prisma.lessonProgress.upsert({
        where: key,
        create: { enrollmentId: enrollment.id, lessonId, status: 'COMPLETED', completedAt: now },
        update: { status: 'COMPLETED', completedAt: now },
      });
    }
    const { lessons } = await this.lessonsInOrder(lesson.module.courseId);
    const i = lessons.findIndex((l) => l.id === lessonId);
    return {
      status: 'COMPLETED' as const,
      nextLessonId: i >= 0 && i < lessons.length - 1 ? lessons[i + 1]!.id : null,
    };
  }

  /** Remembers where the child stopped a video, to resume next time. */
  async savePosition(childId: string, lessonId: string, body: unknown) {
    const positionSec = (body as { positionSec?: unknown } | null)?.positionSec;
    if (
      typeof positionSec !== 'number' ||
      !Number.isInteger(positionSec) ||
      positionSec < 0 ||
      positionSec > 86_400
    ) {
      throw new BadRequestException('positionSec must be a whole number of seconds.');
    }
    const { lesson, enrollment } = await this.access(childId, lessonId);
    if (lesson.type !== 'VIDEO' && !lesson.file?.mime.startsWith('video/')) {
      throw new BadRequestException('Only video lessons have a position.');
    }
    await this.prisma.lessonProgress.upsert({
      where: { enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId } },
      create: { enrollmentId: enrollment.id, lessonId, status: 'IN_PROGRESS', positionSec },
      update: { positionSec },
    });
    return { positionSec };
  }

  /**
   * The kids dashboard: courses, where to continue, next classes, this week, achievements.
   * Everything comes from the child's own enrollments and progress.
   */
  async dashboard(childId: string, now = new Date()) {
    const active = await this.enrollments(childId);
    const courses = [];
    const seen = new Set<string>();
    for (const e of active) {
      if (seen.has(e.cohort.courseId)) continue;
      seen.add(e.cohort.courseId);
      const { doneSet: _, ...card } = await this.summary(e);
      courses.push(card);
    }

    // every lesson the child ever finished (any enrollment), counted once at its first completion
    const done = await this.prisma.lessonProgress.findMany({
      where: { status: 'COMPLETED', enrollment: { childId } },
      include: {
        lesson: { include: { module: { include: { course: { include: { program: true } } } } } },
      },
      orderBy: { completedAt: 'asc' },
    });
    const firstByLesson = new Map<string, (typeof done)[number]>();
    for (const p of done) if (!firstByLesson.has(p.lessonId)) firstByLesson.set(p.lessonId, p);
    const events: CompletionEvent[] = [...firstByLesson.values()].map((p) => ({
      at: p.completedAt!,
      minutes: p.lesson.durationMinutes ?? 0,
      field: p.lesson.module.course.program.field,
    }));

    // a course is finished when every published lesson is done; dated by the last one
    const finishes: Date[] = [];
    const courseIds = [
      ...new Set([...firstByLesson.values()].map((p) => p.lesson.module.courseId)),
    ];
    for (const courseId of courseIds) {
      const { lessons } = await this.lessonsInOrder(courseId);
      const times = lessons.map((l) => firstByLesson.get(l.id)?.completedAt);
      if (lessons.length && times.every(Boolean)) {
        finishes.push(new Date(Math.max(...times.map((t) => t!.getTime()))));
      }
    }

    const continueRow = await this.prisma.lessonProgress.findFirst({
      where: {
        status: 'IN_PROGRESS',
        lesson: { published: true },
        enrollmentId: { in: active.map((e) => e.id) },
      },
      orderBy: { updatedAt: 'desc' },
      include: { lesson: { include: { module: { include: { course: true } } } } },
    });

    const sessions = await this.prisma.cohortSession.findMany({
      where: { cohortId: { in: active.map((e) => e.cohortId) }, startsAt: { gte: now } },
      orderBy: { startsAt: 'asc' },
      take: 3,
      include: { cohort: { include: { course: true } } },
    });

    const week = Array.from({ length: 7 }, (_, i) =>
      saudiDay(new Date(now.getTime() - (6 - i) * 86_400_000)),
    );
    const perDay = new Map<string, number>();
    for (const e of events) perDay.set(saudiDay(e.at), (perDay.get(saudiDay(e.at)) ?? 0) + 1);

    return {
      courses,
      continueLesson: continueRow
        ? {
            lessonId: continueRow.lessonId,
            courseSlug: continueRow.lesson.module.course.slug,
            title: L(continueRow.lesson.titleAr, continueRow.lesson.titleEn),
            courseName: L(
              continueRow.lesson.module.course.nameAr,
              continueRow.lesson.module.course.nameEn,
            ),
          }
        : null,
      nextSessions: sessions.map((x) => ({
        startsAt: x.startsAt.toISOString(),
        minutes: x.minutes,
        courseSlug: x.cohort.course.slug,
        courseName: L(x.cohort.course.nameAr, x.cohort.course.nameEn),
      })),
      stats: {
        lessonsCompleted: events.length,
        coursesCompleted: finishes.length,
        minutesLearned: events.reduce((n, e) => n + e.minutes, 0),
        currentStreak: streaks(events, 1, now).current,
      },
      week: week.map((day) => ({ day, lessons: perDay.get(day) ?? 0 })),
      achievements: computeAchievements(events, finishes, now),
    };
  }

  async file(childId: string, lessonId: string, range?: string) {
    const { lesson } = await this.access(childId, lessonId);
    if (!lesson.fileId) throw new NotFoundException('This lesson has no file.');
    return this.content.openFile(lesson.fileId, range);
  }
}
