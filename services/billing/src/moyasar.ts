import type { BillingConfig } from './config';

/**
 * The few Moyasar calls we need (ADR 0016): an invoice is a hosted payment page; we read it back
 * to learn the truth about a payment, cancel it when the seat hold ends, and refund its payment.
 * Docs: https://docs.moyasar.com/api/invoices/01-create-invoice
 */
export const MOYASAR = Symbol('MOYASAR');

export type InvoiceStatus =
  | 'initiated'
  | 'paid'
  | 'failed'
  | 'refunded'
  | 'canceled'
  | 'on_hold'
  | 'expired'
  | 'voided';

export interface MoyasarPayment {
  id: string;
  status: string;
  amount: number;
  currency: string;
  invoice_id?: string | null;
}

export interface MoyasarInvoice {
  id: string;
  status: InvoiceStatus;
  amount: number;
  currency: string;
  url: string;
  payments?: MoyasarPayment[] | null;
}

export interface CreateInvoice {
  amount: number;
  currency: 'SAR';
  description: string;
  success_url: string;
  back_url: string;
  /** ISO 8601; the payer cannot pay after this */
  expired_at: string;
}

export interface MoyasarClient {
  createInvoice(input: CreateInvoice): Promise<MoyasarInvoice>;
  getInvoice(id: string): Promise<MoyasarInvoice>;
  cancelInvoice(id: string): Promise<MoyasarInvoice>;
  /** full refund when amount is omitted */
  refundPayment(paymentId: string, amount?: number): Promise<MoyasarPayment>;
}

export class MoyasarError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
  }
}

export function httpMoyasar(config: BillingConfig): MoyasarClient {
  // HTTP Basic: the secret key is the user name, the password is empty
  const auth = `Basic ${Buffer.from(`${config.MOYASAR_SECRET_KEY}:`).toString('base64')}`;
  const base = config.MOYASAR_API_URL.replace(/\/$/, '');

  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        authorization: auth,
        accept: 'application/json',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    }).catch((err: Error) => {
      throw new MoyasarError(`Moyasar unreachable: ${err.message}`, null);
    });
    if (!res.ok) {
      // the error body may echo request data; keep only its type for the logs
      const type = await res
        .json()
        .then((j: { type?: string }) => j.type ?? 'error')
        .catch(() => 'error');
      throw new MoyasarError(`Moyasar ${method} ${path.split('/')[1]} failed: ${res.status} ${type}`, res.status);
    }
    return (await res.json()) as T;
  }

  return {
    createInvoice: (input) => call('POST', '/invoices', input),
    getInvoice: (id) => call('GET', `/invoices/${encodeURIComponent(id)}`),
    cancelInvoice: (id) => call('PUT', `/invoices/${encodeURIComponent(id)}/cancel`),
    refundPayment: (paymentId, amount) =>
      call('POST', `/payments/${encodeURIComponent(paymentId)}/refund`, amount ? { amount } : {}),
  };
}
