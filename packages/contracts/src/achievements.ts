import type { Localized } from './cms';
import type { LearnerCourse } from './lms';

/**
 * Kids achievements (Step 12). Earned from real learning only, computed from the child's own
 * progress, never stored separately and never compared with other children.
 */
export const ACHIEVEMENTS = [
  { key: 'first-lesson', kind: 'lessons', target: 1 },
  { key: 'five-lessons', kind: 'lessons', target: 5 },
  { key: 'twenty-lessons', kind: 'lessons', target: 20 },
  { key: 'hour-of-learning', kind: 'minutes', target: 60 },
  { key: 'first-course', kind: 'courses', target: 1 },
  { key: 'three-day-streak', kind: 'streak', target: 3 },
  { key: 'two-fields', kind: 'fields', target: 2 },
] as const;
export type AchievementKey = (typeof ACHIEVEMENTS)[number]['key'];

export interface AchievementState {
  key: AchievementKey;
  target: number;
  current: number;
  earned: boolean;
  earnedAt: string | null;
}

/** One finished lesson (each lesson counts once, at its first completion). */
export interface CompletionEvent {
  at: Date;
  minutes: number;
  field: string;
}

/** Saudi calendar day of an instant (fixed +03:00, no daylight saving). */
export const saudiDay = (d: Date) =>
  new Date(d.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);

const dayAfter = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

/** Longest run of consecutive days, the instant it first reached `target`, and today's run. */
export function streaks(events: CompletionEvent[], target: number, now = new Date()) {
  const firstByDay = new Map<string, Date>();
  for (const e of [...events].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    const d = saudiDay(e.at);
    if (!firstByDay.has(d)) firstByDay.set(d, e.at);
  }
  const days = [...firstByDay.keys()].sort();
  let longest = 0;
  let run = 0;
  let reachedAt: Date | null = null;
  let prev: string | null = null;
  for (const d of days) {
    run = prev && dayAfter(prev) === d ? run + 1 : 1;
    longest = Math.max(longest, run);
    if (!reachedAt && run >= target) reachedAt = firstByDay.get(d)!;
    prev = d;
  }
  // the current streak counts if the child learned today or yesterday
  const today = saudiDay(now);
  const yesterday = saudiDay(new Date(now.getTime() - 86_400_000));
  let current = 0;
  if (prev === today || prev === yesterday) {
    current = 1;
    for (let i = days.length - 1; i > 0 && dayAfter(days[i - 1]!) === days[i]; i--) current++;
  }
  return { longest, reachedAt, current };
}

export function computeAchievements(
  events: CompletionEvent[],
  courseFinishes: Date[],
  now = new Date(),
): AchievementState[] {
  const sorted = [...events].sort((a, b) => a.at.getTime() - b.at.getTime());
  const finishes = [...courseFinishes].sort((a, b) => a.getTime() - b.getTime());

  return ACHIEVEMENTS.map((a) => {
    let current = 0;
    let earnedAt: Date | null = null;
    switch (a.kind) {
      case 'lessons':
        current = sorted.length;
        earnedAt = sorted[a.target - 1]?.at ?? null;
        break;
      case 'minutes': {
        let sum = 0;
        for (const e of sorted) {
          sum += e.minutes;
          if (!earnedAt && sum >= a.target) earnedAt = e.at;
        }
        current = sum;
        break;
      }
      case 'courses':
        current = finishes.length;
        earnedAt = finishes[a.target - 1] ?? null;
        break;
      case 'fields': {
        const seen = new Set<string>();
        for (const e of sorted) {
          seen.add(e.field);
          if (!earnedAt && seen.size >= a.target) earnedAt = e.at;
        }
        current = seen.size;
        break;
      }
      case 'streak': {
        const s = streaks(sorted, a.target, now);
        current = s.longest;
        earnedAt = s.reachedAt;
        break;
      }
    }
    return {
      key: a.key,
      target: a.target,
      current: Math.min(current, a.target),
      earned: earnedAt !== null,
      earnedAt: earnedAt ? earnedAt.toISOString() : null,
    };
  });
}

/** The kids dashboard in one call. */
export interface LearnerDashboard {
  courses: LearnerCourse[];
  /** the lesson the child opened most recently and has not finished */
  continueLesson: {
    lessonId: string;
    courseSlug: string;
    title: Localized;
    courseName: Localized;
  } | null;
  nextSessions: { startsAt: string; minutes: number; courseSlug: string; courseName: Localized }[];
  stats: {
    lessonsCompleted: number;
    coursesCompleted: number;
    minutesLearned: number;
    currentStreak: number;
  };
  /** the last 7 Saudi days, oldest first */
  week: { day: string; lessons: number }[];
  achievements: AchievementState[];
}
