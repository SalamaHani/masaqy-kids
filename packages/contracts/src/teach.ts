import type { Localized } from './cms';

/**
 * The trainer's side (Step 14): their groups, their week, attendance and the group report.
 * A trainer sees only the children's display names, never parent details or payments.
 */

export const ATTENDANCE_STATUSES = ['PRESENT', 'LATE', 'ABSENT', 'EXCUSED'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

/** Attendance can be taken from this many minutes before a session starts. */
export const ATTENDANCE_OPENS_MINUTES_BEFORE = 30;

export interface TeachSession {
  id: string;
  cohortId: string;
  index: number;
  startsAt: string;
  minutes: number;
  courseName: Localized;
  /** children marked so far / children in the group */
  marked: number;
  students: number;
}

export interface TeachCohort {
  id: string;
  courseName: Localized;
  programName: Localized;
  status: 'ACTIVE' | 'CANCELLED';
  location: Localized;
  startsAt: string | null;
  endsAt: string | null;
  students: number;
  sessionsCount: number;
  sessionsDone: number;
  nextSession: TeachSession | null;
  /** submissions waiting for a score */
  toReview: number;
}

export interface AttendanceRow {
  enrollmentId: string;
  childName: string;
  status: AttendanceStatus | null;
  note: string;
}

export interface AttendanceSheet {
  session: TeachSession;
  /** false until ATTENDANCE_OPENS_MINUTES_BEFORE the start */
  canMark: boolean;
  rows: AttendanceRow[];
}

export interface AttendanceCounts {
  present: number;
  late: number;
  absent: number;
  excused: number;
  /** (present + late) / marked sessions, rounded; null before any mark */
  rate: number | null;
}

export interface GroupReportStudent {
  enrollmentId: string;
  childName: string;
  completedLessons: number;
  progressPercent: number;
  attendance: AttendanceCounts;
  /** average of the child's best score in each quiz tried; null if none */
  quizAverage: number | null;
  quizzesPassed: number;
  assignmentsSubmitted: number;
  /** average reviewed score as a percent of the maximum; null if none reviewed */
  assignmentAverage: number | null;
  /** every published lesson completed: a certificate can be issued */
  eligible: boolean;
  certificate: { id: string; code: string; revoked: boolean } | null;
}

export interface GroupReport {
  cohort: TeachCohort;
  sessions: (TeachSession & { past: boolean })[];
  lessons: { id: string; title: Localized; type: string; completed: number }[];
  quizzes: number;
  assignments: number;
  students: GroupReportStudent[];
  /** whole-group figures, null when there is nothing to average yet */
  averages: {
    progress: number | null;
    attendance: number | null;
    quiz: number | null;
    assignment: number | null;
  };
}

export function attendanceRate(c: Omit<AttendanceCounts, 'rate'>): number | null {
  const marked = c.present + c.late + c.absent + c.excused;
  return marked ? Math.round(((c.present + c.late) / marked) * 100) : null;
}

export function average(xs: (number | null)[]): number | null {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
}
