import type { Localized } from './cms';
import type { ProgramField } from './catalog';

/**
 * Course content (requirements §5: modules and lessons) and learning progress (Step 11).
 * A course has ordered modules; a module has ordered lessons.
 */

export const LESSON_TYPES = ['VIDEO', 'TEXT', 'FILE', 'LIVE', 'QUIZ', 'ACTIVITY'] as const;
export type LessonType = (typeof LESSON_TYPES)[number];

/**
 * Types an admin can create today. ACTIVITY arrives with the Smart Learning Center (Step 18);
 * until then it is rejected instead of half-working.
 */
export const AUTHORABLE_LESSON_TYPES = [
  'VIDEO',
  'TEXT',
  'FILE',
  'LIVE',
  'QUIZ',
] as const satisfies readonly LessonType[];
export type AuthorableLessonType = (typeof AUTHORABLE_LESSON_TYPES)[number];

/** Live lessons may link only to these meeting services (a child never gets an arbitrary link). */
export const LIVE_HOSTS = [
  'zoom.us',
  'meet.google.com',
  'teams.microsoft.com',
  'teams.live.com',
] as const;

export function isAllowedLiveUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' || u.username || u.password) return false;
    const host = u.hostname.toLowerCase();
    return LIVE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

/** Lesson files: checked by their first bytes, never by name or browser-sent type. */
export const LESSON_FILE_KINDS = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'audio/mpeg': 'mp3',
} as const;
export type LessonFileMime = keyof typeof LESSON_FILE_KINDS;
/** 200 MB: enough for a short lesson video; bigger videos should be compressed first. */
export const LESSON_FILE_MAX_BYTES = 200 * 1024 * 1024;

export interface LessonFileInfo {
  id: string;
  name: string;
  mime: LessonFileMime;
  size: number;
}

export interface LessonSummary {
  id: string;
  type: LessonType;
  title: Localized;
  durationMinutes: number | null;
  position: number;
  published: boolean;
}

export interface Lesson extends LessonSummary {
  moduleId: string;
  body: Localized;
  file: LessonFileInfo | null;
  liveUrl: string | null;
  liveAt: string | null;
}

export interface CourseModule {
  id: string;
  title: Localized;
  summary: Localized;
  position: number;
  lessons: LessonSummary[];
}

export const ENROLLMENT_STATUSES = ['ACTIVE', 'COMPLETED', 'CANCELLED'] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];
/** MANUAL = added by staff (cash, scholarship, school group); PAYMENT = online checkout (Step 16). */
export const ENROLLMENT_SOURCES = ['MANUAL', 'PAYMENT'] as const;
export type EnrollmentSource = (typeof ENROLLMENT_SOURCES)[number];

export interface AdminEnrollment {
  id: string;
  childId: string;
  parentId: string;
  childName: string;
  status: EnrollmentStatus;
  source: EnrollmentSource;
  createdAt: string;
  progressPercent: number;
}

export const PROGRESS_STATUSES = ['IN_PROGRESS', 'COMPLETED'] as const;
export type ProgressStatus = (typeof PROGRESS_STATUSES)[number];

/** A child's course in the kids space. */
export interface LearnerCourse {
  enrollmentId: string;
  course: { slug: string; name: Localized; field: ProgramField };
  startsAt: string | null;
  endsAt: string | null;
  totalLessons: number;
  completedLessons: number;
  progressPercent: number;
  nextLessonId: string | null;
}

export interface LearnerLessonSummary extends Omit<LessonSummary, 'published'> {
  status: ProgressStatus | null;
}

export interface LearnerOutline extends LearnerCourse {
  modules: (Omit<CourseModule, 'lessons'> & { lessons: LearnerLessonSummary[] })[];
}

export interface LearnerLesson extends Omit<Lesson, 'published' | 'moduleId'> {
  /** last watched second of the lesson video, to resume */
  positionSec: number;
  courseSlug: string;
  module: { id: string; title: Localized };
  status: ProgressStatus | null;
  previousLessonId: string | null;
  nextLessonId: string | null;
}

export const percent = (done: number, total: number) =>
  total ? Math.round((done / total) * 100) : 0;
