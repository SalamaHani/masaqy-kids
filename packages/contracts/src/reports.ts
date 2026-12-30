/**
 * Admin dashboard and reports (requirements §9, Step 20, ADR 0020). Each service reports on its
 * own data at GET /admin/reports/<service>?from=&to= (permission reports.read); the admin page
 * puts them together. Figures only: no names, contact details or child data.
 */

/** the longest period one report may cover */
export const REPORT_MAX_DAYS = 366;

export interface ReportRange {
  /** ISO dates (inclusive start, exclusive end) */
  from: string;
  to: string;
}

export interface Count {
  key: string;
  count: number;
}

export interface IdentityReport extends ReportRange {
  parents: number;
  children: number;
  trainers: number;
  /** accounts created in the period */
  newParents: number;
  newChildren: number;
  /** by age band 4–6, 7–9, 10–12, 13–16 */
  childrenByAge: Count[];
  /** parents who signed in during the period */
  activeParents: number;
}

export interface CourseRow {
  courseId: string;
  title: { ar: string; en: string };
  enrollments: number;
  active: number;
  completed: number;
  /** average share of lessons completed by active and completed learners, 0–100 */
  progress: number;
}

export interface LmsReport extends ReportRange {
  programs: number;
  coursesPublished: number;
  cohortsRunning: number;
  /** enrollments created in the period, by status now */
  enrollmentsByStatus: Count[];
  newEnrollments: number;
  courses: CourseRow[];
  /** sessions held in the period */
  attendance: {
    marked: number;
    present: number;
    late: number;
    absent: number;
    excused: number;
    rate: number;
  };
  certificatesIssued: number;
  lessonsCompleted: number;
  /** waiting for someone on the team (alerts) */
  pending: {
    projectsToReview: number;
    submissionsToReview: number;
    newMessages: number;
    newPartnerships: number;
    openTickets: number;
    /** domain events that could not be delivered (ADR 0017) */
    stuckEvents: number;
  };
}

export interface BillingReport extends ReportRange {
  ordersByStatus: Count[];
  /** paid in the period, in halalas */
  revenue: number;
  refunded: number;
  paidOrders: number;
  currency: string;
  /** paid revenue per course in the period */
  byCourse: {
    courseSlug: string;
    title: { ar: string; en: string };
    orders: number;
    revenue: number;
  }[];
  pending: { awaitingPayment: number; unconfirmedSeats: number; stuckEvents: number };
}

export interface ActivitiesReport extends ReportRange {
  sessions: number;
  minutes: number;
  /** distinct children who played */
  children: number;
  byActivity: { slug: string; sessions: number; minutes: number; children: number }[];
  artworksSaved: number;
  resultsDone: number;
}

export interface NotificationsReport extends ReportRange {
  emailsSent: number;
  emailsFailed: number;
  emailsPending: number;
  inAppCreated: number;
}
