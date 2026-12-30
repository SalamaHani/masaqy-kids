/**
 * Role-based access control catalog. Single source of truth for every service.
 *
 * Permissions cover STAFF actions only. Parents and children never get broad permissions:
 * their access is decided by ownership checks inside each service
 * (a parent may read only their own children, a trainer only their assigned cohorts).
 */

export const ROLES = ['ADMIN', 'TRAINER', 'PARENT', 'CHILD'] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = {
  // identity
  'users.read': 'View users',
  'users.manage': 'Create, disable and edit users',
  'roles.manage': 'Assign roles to users',
  'audit.read': 'View the audit log',
  // content & catalog (Steps 7–10)
  'cms.manage': 'Edit website pages, FAQ and settings',
  'catalog.manage': 'Manage programs, courses and cohorts',
  'lessons.manage': 'Manage modules, lessons and materials',
  // operations
  'enrollments.read': 'View enrollments',
  'enrollments.manage': 'Change enrollments',
  'payments.read': 'View payments and invoices',
  'payments.refund': 'Issue refunds',
  'gallery.moderate': 'Approve projects for the public gallery',
  'partnerships.manage': 'Handle school and nursery requests',
  'support.manage': 'Handle support tickets and contact messages',
  'activities.manage': 'Manage smart activities and coloring templates',
  'notifications.send': 'Send notifications',
  'reports.read': 'View reports',
  // trainer scope (always combined with an assigned-cohort check)
  'cohorts.teach': 'Teach assigned cohorts: attendance, assignments, feedback',
} as const;

export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  ADMIN: ALL_PERMISSIONS,
  // never payments.*, never users.* (requirement: trainers cannot see payment data or users outside their scope)
  TRAINER: ['cohorts.teach'],
  PARENT: [],
  CHILD: [],
};

/** Roles that can sign themselves up. Everyone else is invited by an admin. */
export const SELF_SIGNUP_ROLE: Role = 'PARENT';
/** Roles an admin can invite as staff. */
export const STAFF_ROLES: readonly Role[] = ['ADMIN', 'TRAINER'];
