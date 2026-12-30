import type { Localized } from './cms';

/**
 * Orders and payments (Step 16, requirements §10). Payment states: pending, paid, failed,
 * cancelled, refunded. No card data ever reaches our services: parents pay on Moyasar's page.
 */

export const ORDER_STATUSES = ['PENDING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Why a checkout could not start; the website shows a message for each. */
export const CHECKOUT_ERRORS = [
  'FULL',
  'CLOSED',
  'AGE',
  'ALREADY_ENROLLED',
  'PAYMENT_IN_PROGRESS',
  'TERMS',
  'PROVIDER',
] as const;
export type CheckoutError = (typeof CHECKOUT_ERRORS)[number];

export interface OrderView {
  id: string;
  /** receipt number, once paid */
  number: string | null;
  status: OrderStatus;
  childId: string;
  childName: string;
  cohortId: string;
  courseSlug: string;
  courseName: Localized;
  programName: Localized;
  cohortStartsAt: string | null;
  amountHalalas: number;
  currency: 'SAR';
  provider: 'MOYASAR' | 'FREE';
  /** the hosted payment page, while the order can still be paid */
  checkoutUrl: string | null;
  expiresAt: string;
  createdAt: string;
  paidAt: string | null;
  failedAt: string | null;
  cancelledAt: string | null;
  refundedAt: string | null;
  /** e.g. EXPIRED, PARENT_CANCELLED, SEAT_UNAVAILABLE, or a staff refund reason */
  statusReason: string;
}

export interface AdminOrderView extends OrderView {
  parentId: string;
  providerPaymentId: string | null;
}

export interface CheckoutResult {
  orderId: string;
  status: OrderStatus;
  /** go here to pay; null for a free course (already confirmed) */
  checkoutUrl: string | null;
}
