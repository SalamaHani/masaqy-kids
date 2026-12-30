/** Support tickets (Step 20, ADR 0020): a signed-in parent asks, staff with support.manage answer. */

export const SUPPORT_CATEGORIES = [
  'ACCOUNT',
  'ENROLLMENT',
  'PAYMENT',
  'LEARNING',
  'TECHNICAL',
  'OTHER',
] as const;
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

/** OPEN: waiting for the team · ANSWERED: waiting for the parent · CLOSED */
export const TICKET_STATUSES = ['OPEN', 'ANSWERED', 'CLOSED'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

/** open + answered tickets one person may have at a time */
export const MAX_ACTIVE_TICKETS = 5;
export const MAX_TICKET_MESSAGES = 50;
export const TICKET_SUBJECT_MAX = 120;
export const TICKET_BODY_MAX = 3000;

export interface TicketMessageView {
  id: string;
  fromStaff: boolean;
  body: string;
  createdAt: string;
}

export interface TicketSummary {
  id: string;
  /** short number people can quote, e.g. #1042 */
  number: number;
  subject: string;
  category: SupportCategory;
  status: TicketStatus;
  childId: string | null;
  createdAt: string;
  lastMessageAt: string;
}

export interface TicketView extends TicketSummary {
  messages: TicketMessageView[];
}

/** what staff see: the requester's id too (names come from identity on the admin page) */
export interface AdminTicketSummary extends TicketSummary {
  requesterId: string;
  messages?: TicketMessageView[];
}
