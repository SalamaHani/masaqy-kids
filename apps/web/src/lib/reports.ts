import 'server-only';
import type {
  ActivitiesReport,
  BillingReport,
  IdentityReport,
  LmsReport,
  NotificationsReport,
} from '@masaqy/contracts';
import type { Locale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';

export interface Reports {
  identity: IdentityReport | null;
  lms: LmsReport | null;
  billing: BillingReport | null;
  activities: ActivitiesReport | null;
  notifications: NotificationsReport | null;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** ?from=&to= as the services expect them, or nothing (the services default to 30 days). */
export function rangeQuery(from?: string, to?: string): string {
  const q = new URLSearchParams();
  if (from && DATE.test(from)) q.set('from', from);
  if (to && DATE.test(to)) q.set('to', to);
  const s = q.toString();
  return s ? `?${s}` : '';
}

/**
 * Every service's report for one period (ADR 0020). A part the person may not see
 * (billing needs payments.read too) or that is down comes back as null.
 */
export async function loadReports(query: string): Promise<Reports> {
  const get = async <T>(service: string) => {
    const res = await asStaff<T>(`/admin/reports/${service}${query}`);
    return res.ok ? res.data : null;
  };
  const [identity, lms, billing, activities, notifications] = await Promise.all([
    get<IdentityReport>('identity'),
    get<LmsReport>('lms'),
    get<BillingReport>('billing'),
    get<ActivitiesReport>('activities'),
    get<NotificationsReport>('notifications'),
  ]);
  return { identity, lms, billing, activities, notifications };
}

export function formatMoney(halalas: number, lang: Locale): string {
  return new Intl.NumberFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', {
    style: 'currency',
    currency: 'SAR',
    maximumFractionDigits: 0,
  }).format(halalas / 100);
}

export const formatNumber = (n: number, lang: Locale) =>
  new Intl.NumberFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB').format(n);

/** the last day a report covers (the services send `to` as an exclusive end) */
export const lastDay = (toIso: string) =>
  new Date(new Date(toIso).getTime() - 86_400_000).toISOString().slice(0, 10);

/** One cell; text that a spreadsheet would run as a formula is quoted with a leading '. */
function cell(v: string | number): string {
  let s = String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** The whole report as section,item,value rows (UTF-8 with BOM so Excel shows Arabic). */
export function reportsCsv(r: Reports, lang: Locale): string {
  const rows: (string | number)[][] = [['section', 'item', 'value']];
  const add = (section: string, obj: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(obj)) if (typeof v === 'number') rows.push([section, k, v]);
  };
  const any = r.identity ?? r.lms ?? r.billing ?? r.activities ?? r.notifications;
  if (any) rows.push(['period', 'from', any.from.slice(0, 10)], ['period', 'to', lastDay(any.to)]);
  if (r.identity) {
    add('accounts', r.identity as unknown as Record<string, unknown>);
    for (const b of r.identity.childrenByAge) rows.push(['children_by_age', b.key, b.count]);
  }
  if (r.lms) {
    const l = r.lms;
    add('learning', l as unknown as Record<string, unknown>);
    for (const s of l.enrollmentsByStatus) rows.push(['enrollments_by_status', s.key, s.count]);
    add('attendance', l.attendance as unknown as Record<string, unknown>);
    add('pending', l.pending as unknown as Record<string, unknown>);
    for (const c of l.courses) {
      const name = c.title[lang];
      rows.push(
        ['course_enrollments', name, c.enrollments],
        ['course_active', name, c.active],
        ['course_completed', name, c.completed],
        ['course_progress_percent', name, c.progress],
      );
    }
  }
  if (r.billing) {
    const b = r.billing;
    rows.push(
      ['payments', 'revenue_sar', b.revenue / 100],
      ['payments', 'refunded_sar', b.refunded / 100],
      ['payments', 'paidOrders', b.paidOrders],
    );
    for (const s of b.ordersByStatus) rows.push(['orders_by_status', s.key, s.count]);
    add('payments_pending', b.pending as unknown as Record<string, unknown>);
    for (const c of b.byCourse) rows.push(['course_revenue_sar', c.title[lang], c.revenue / 100]);
  }
  if (r.activities) {
    add('smart_center', r.activities as unknown as Record<string, unknown>);
    for (const a of r.activities.byActivity) {
      rows.push(
        ['app_sessions', a.slug, a.sessions],
        ['app_minutes', a.slug, a.minutes],
        ['app_children', a.slug, a.children],
      );
    }
  }
  if (r.notifications) add('messages', r.notifications as unknown as Record<string, unknown>);
  return '﻿' + rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
