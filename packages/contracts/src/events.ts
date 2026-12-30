/**
 * Domain events (ADR 0017). Services write them to their own outbox table in the same
 * transaction as the change, and a relay publishes them to the RabbitMQ topic exchange
 * `masaqy.events` with the event type as the routing key. Consumers must be idempotent:
 * delivery is at least once, so the same `id` can arrive twice.
 *
 * Payloads carry ids and the few display texts a message needs. Never contact details (the
 * notifications service looks those up itself), never tokens, never card data.
 */

export const EVENTS_EXCHANGE = 'masaqy.events';

export interface Bilingual {
  ar: string;
  en: string;
}

export interface EventPayloads {
  /** billing: a parent's payment went through and the seat is confirmed */
  'billing.order.paid': {
    orderId: string;
    parentId: string;
    childName: string;
    courseName: Bilingual;
    /** halalas (1 SAR = 100) */
    amount: number;
    currency: string;
    receiptNumber: string | null;
  };
  /** billing: staff refunded an order (fully or in part) */
  'billing.order.refunded': {
    orderId: string;
    parentId: string;
    childName: string;
    courseName: Bilingual;
    amount: number;
    currency: string;
  };
  /** catalog-lms: staff enrolled a child without online payment (cash, scholarship, school) */
  'lms.enrollment.activated': {
    childId: string;
    enrollmentId: string;
    parentId: string;
    childName: string;
    courseName: Bilingual;
    startsAt: string | null;
  };
  /** catalog-lms: a course certificate was issued */
  'lms.certificate.issued': {
    childId: string;
    certificateId: string;
    parentId: string;
    childName: string;
    courseName: Bilingual;
    code: string;
  };
  /** catalog-lms: staff approved or declined a project for the gallery */
  'lms.project.reviewed': {
    childId: string;
    projectId: string;
    parentId: string;
    childName: string;
    title: string;
    approved: boolean;
  };
  /** catalog-lms: a trainer reviewed a homework submission */
  'lms.submission.reviewed': {
    childId: string;
    submissionId: string;
    parentId: string;
    childName: string;
    assignmentTitle: Bilingual;
  };
  /** catalog-lms: a child was marked absent from a session */
  'lms.attendance.absent': {
    childId: string;
    attendanceId: string;
    parentId: string;
    childName: string;
    courseName: Bilingual;
    sessionStartsAt: string;
  };
  /** catalog-lms: someone sent the contact or the partnership form (alert for the team) */
  'cms.form.submitted': {
    formId: string;
    kind: 'contact' | 'partnership';
  };
  /** catalog-lms: a parent opened a support ticket (alert for the team) */
  'support.ticket.opened': {
    ticketId: string;
    number: number;
  };
  /** catalog-lms: staff answered a parent's support ticket */
  'support.ticket.replied': {
    ticketId: string;
    number: number;
    parentId: string;
    subject: string;
  };
}

export type EventType = keyof EventPayloads;
export const EVENT_TYPES = [
  'billing.order.paid',
  'billing.order.refunded',
  'lms.enrollment.activated',
  'lms.certificate.issued',
  'lms.project.reviewed',
  'lms.submission.reviewed',
  'lms.attendance.absent',
  'cms.form.submitted',
  'support.ticket.opened',
  'support.ticket.replied',
] as const satisfies readonly EventType[];

export interface EventEnvelope<T extends EventType = EventType> {
  /** unique per event: the consumer's idempotency key */
  id: string;
  type: T;
  /** ISO time the change happened (when the outbox row was written) */
  occurredAt: string;
  /** the service that wrote it */
  source: string;
  payload: EventPayloads[T];
}
