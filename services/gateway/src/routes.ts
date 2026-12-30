/**
 * The public API surface. Only paths listed here are reachable from outside;
 * everything else (service /health, /docs, /.well-known, unknown paths) answers 404.
 *
 * Public prefix: /api/v1. "/api/v1/auth/login" is forwarded to identity as "/auth/login".
 */

export type ServiceName = 'identity' | 'lms' | 'billing' | 'notifications' | 'activities';

export type AuthMode =
  /** no token needed (sign up, login...) */
  | 'public'
  /** a valid access token is required; the service still checks permissions and ownership */
  | 'required';

export interface RouteRule {
  /** path prefix after /api/v1 */
  prefix: string;
  service: ServiceName;
  auth: AuthMode;
  /**
   * Which token scope may use a "required" route. Default "user" (adults).
   * Child tokens are refused on every adult route at the gateway already.
   */
  scope?: 'user' | 'child';
  /** larger body limit for this route (e.g. image uploads); default MAX_BODY_BYTES */
  maxBodyBytes?: number;
}

export const API_PREFIX = '/api/v1';

export const ROUTES: readonly RouteRule[] = [
  { prefix: '/auth/', service: 'identity', auth: 'public' },
  { prefix: '/me', service: 'identity', auth: 'required' },
  { prefix: '/children', service: 'identity', auth: 'required' },
  { prefix: '/child/', service: 'identity', auth: 'required', scope: 'child' },
  { prefix: '/admin/users', service: 'identity', auth: 'required' },
  { prefix: '/admin/audit-logs', service: 'identity', auth: 'required' },
  // catalog & LMS: website content, media, forms
  { prefix: '/cms/', service: 'lms', auth: 'public' },
  { prefix: '/media/', service: 'lms', auth: 'public' },
  { prefix: '/forms/', service: 'lms', auth: 'public' },
  { prefix: '/catalog/', service: 'lms', auth: 'public' },
  // lesson files: up to 200 MB + multipart overhead (must come before /admin/catalog/)
  {
    prefix: '/admin/catalog/lesson-files',
    service: 'lms',
    auth: 'required',
    maxBodyBytes: 210_000_000,
  },
  { prefix: '/admin/catalog/', service: 'lms', auth: 'required' },
  // children's homework files: up to 10 MB (before /learn/)
  {
    prefix: '/learn/submission-files',
    service: 'lms',
    auth: 'required',
    scope: 'child',
    maxBodyBytes: 11_000_000,
  },
  // children's project photos: up to 5 MB (before /learn/)
  {
    prefix: '/learn/project-images',
    service: 'lms',
    auth: 'required',
    scope: 'child',
    maxBodyBytes: 5_600_000,
  },
  // the signed-in child's courses and lessons
  { prefix: '/learn/', service: 'lms', auth: 'required', scope: 'child' },
  // 5 MB image + multipart overhead
  { prefix: '/admin/cms/media', service: 'lms', auth: 'required', maxBodyBytes: 5_400_000 },
  { prefix: '/admin/cms/', service: 'lms', auth: 'required' },
  { prefix: '/admin/forms/', service: 'lms', auth: 'required' },
  // support tickets (Step 20): own tickets for signed-in adults, every ticket for support.manage
  { prefix: '/support/', service: 'lms', auth: 'required' },
  // admin reports (Step 20): each service reports on its own data (reports.read)
  { prefix: '/admin/reports/identity', service: 'identity', auth: 'required' },
  { prefix: '/admin/reports/lms', service: 'lms', auth: 'required' },
  { prefix: '/admin/reports/billing', service: 'billing', auth: 'required' },
  { prefix: '/admin/reports/activities', service: 'activities', auth: 'required' },
  { prefix: '/admin/reports/notifications', service: 'notifications', auth: 'required' },
  { prefix: '/admin/support/', service: 'lms', auth: 'required' },
  // a parent's children's certificates and projects (own children only)
  { prefix: '/family/', service: 'lms', auth: 'required' },
  // payments (Step 16): Moyasar's webhook is public (secret token + event id checked in billing)
  { prefix: '/billing/webhooks/', service: 'billing', auth: 'public' },
  { prefix: '/billing/', service: 'billing', auth: 'required' },
  { prefix: '/admin/billing/', service: 'billing', auth: 'required' },
  // the trainer's groups, week, attendance and group report (cohorts.teach, own groups only)
  { prefix: '/teach/', service: 'lms', auth: 'required' },
  // the signed-in adult's own inbox (Step 17)
  { prefix: '/notifications', service: 'notifications', auth: 'required' },
  // Smart Center (Step 18): a child's saved artwork is a canvas PNG up to 2 MB + its state
  {
    prefix: '/play/artworks',
    service: 'activities',
    auth: 'required',
    scope: 'child',
    maxBodyBytes: 2_800_000,
  },
  // coloring books: a coloured page from the canvas, a PNG up to 3 MB (before /play/)
  {
    prefix: '/play/books',
    service: 'activities',
    auth: 'required',
    scope: 'child',
    maxBodyBytes: 3_300_000,
  },
  { prefix: '/play/', service: 'activities', auth: 'required', scope: 'child' },
  // the parent's photo of a child for the coloring books: up to 5 MB (before /activity-log/)
  {
    prefix: '/activity-log/faces/',
    service: 'activities',
    auth: 'required',
    maxBodyBytes: 5_300_000,
  },
  // a parent's view of their children's activities and saved works
  { prefix: '/activity-log/', service: 'activities', auth: 'required' },
  // coloring templates: an SVG up to 400 KB + fields
  {
    prefix: '/admin/activities/',
    service: 'activities',
    auth: 'required',
    maxBodyBytes: 500_000,
  },
];

/** Stricter limits for endpoints attackers like to hammer. Keyed by client IP. */
export interface RateRule {
  name: string;
  method: string;
  path: string;
  limit: number;
  windowSeconds: number;
}

export const RATE_RULES: readonly RateRule[] = [
  { name: 'login', method: 'POST', path: '/auth/login', limit: 10, windowSeconds: 60 },
  { name: 'child-login', method: 'POST', path: '/auth/child-login', limit: 10, windowSeconds: 60 },
  { name: 'register', method: 'POST', path: '/auth/register', limit: 5, windowSeconds: 600 },
  // a parent starting many checkouts in a row is a mistake or an attack (each one holds a seat)
  { name: 'checkout', method: 'POST', path: '/billing/checkout', limit: 10, windowSeconds: 600 },
  { name: 'forgot', method: 'POST', path: '/auth/forgot-password', limit: 5, windowSeconds: 600 },
  {
    name: 'resend',
    method: 'POST',
    path: '/auth/resend-verification',
    limit: 5,
    windowSeconds: 600,
  },
  { name: 'reset', method: 'POST', path: '/auth/reset-password', limit: 10, windowSeconds: 600 },
  { name: 'verify', method: 'POST', path: '/auth/verify-email', limit: 20, windowSeconds: 600 },
  { name: 'refresh', method: 'POST', path: '/auth/refresh', limit: 60, windowSeconds: 60 },
  {
    name: 'partnership',
    method: 'POST',
    path: '/forms/partnership',
    limit: 3,
    windowSeconds: 3600,
  },
  { name: 'contact', method: 'POST', path: '/forms/contact', limit: 5, windowSeconds: 3600 },
];

/** Every client IP, every path. */
export const GLOBAL_RATE: Omit<RateRule, 'method' | 'path'> = {
  name: 'global',
  limit: 300,
  windowSeconds: 60,
};

const segmentBoundary = (path: string, prefix: string) =>
  prefix.endsWith('/')
    ? path.startsWith(prefix)
    : path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}?`);

export function matchRoute(path: string): RouteRule | undefined {
  return ROUTES.find((r) => segmentBoundary(path, r.prefix));
}

export function matchRateRule(method: string, path: string): RateRule | undefined {
  const bare = path.split('?')[0];
  return RATE_RULES.find((r) => r.method === method && r.path === bare);
}
