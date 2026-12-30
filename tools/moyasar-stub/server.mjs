#!/usr/bin/env node
/**
 * A local stand-in for Moyasar, for development and the browser tests only (like Mailpit for
 * email). It speaks the four calls billing uses (create / read / cancel an invoice, refund a
 * payment), serves a clearly labelled TEST payment page, and sends signed webhooks.
 * It never touches real money and listens on 127.0.0.1 only.
 *
 *   pnpm moyasar:stub            (port 4099; billing's .env points MOYASAR_API_URL at it)
 *
 * With real Moyasar test keys you do not need it: set MOYASAR_API_URL=https://api.moyasar.com/v1.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const billingEnv = Object.fromEntries(
  (() => {
    try {
      return readFileSync(join(here, '../../services/billing/.env'), 'utf8')
        .split(/\r?\n/)
        .filter((l) => /^[A-Z_]+=/.test(l))
        .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]);
    } catch {
      return [];
    }
  })(),
);
const PORT = Number(process.env.MOYASAR_STUB_PORT ?? 4099);
const WEBHOOK_URL =
  process.env.MOYASAR_STUB_WEBHOOK_URL ?? 'http://localhost:4000/api/v1/billing/webhooks/moyasar';
const WEBHOOK_SECRET = process.env.MOYASAR_WEBHOOK_SECRET ?? billingEnv.MOYASAR_WEBHOOK_SECRET ?? '';
const BASE = `http://localhost:${PORT}`;

/** @type {Map<string, any>} */
const invoices = new Map();

const json = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};
const html = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'x-frame-options': 'DENY' });
  res.end(body);
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  if ((req.headers['content-type'] ?? '').includes('application/json')) return JSON.parse(raw);
  return Object.fromEntries(new URLSearchParams(raw));
}

function authorised(req) {
  const h = req.headers.authorization ?? '';
  if (!h.startsWith('Basic ')) return false;
  const user = Buffer.from(h.slice(6), 'base64').toString('utf8').split(':')[0];
  return /^sk_test_\w+$/.test(user);
}

function expired(inv) {
  return inv.expired_at && new Date(inv.expired_at) <= new Date();
}

async function sendWebhook(type, payment) {
  if (!WEBHOOK_SECRET) return;
  await fetch(WEBHOOK_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      id: randomUUID(),
      type,
      created_at: new Date().toISOString(),
      secret_token: WEBHOOK_SECRET,
      account_name: 'MASAQY Kids (local stub)',
      live: false,
      data: payment,
    }),
  }).catch((err) => console.error('webhook failed:', err.message));
}

function page(inv) {
  const amount = (inv.amount / 100).toFixed(2);
  const closed = inv.status !== 'initiated' || expired(inv);
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>صفحة دفع تجريبية</title>
<style>body{font-family:system-ui,sans-serif;background:#f4f1f8;margin:0;padding:24px;color:#2b2340}
main{max-width:440px;margin:0 auto;background:#fff;border-radius:16px;padding:24px;box-shadow:0 2px 10px #0001}
.warn{background:#fff3cd;color:#7a5b00;border-radius:10px;padding:10px 12px;font-size:14px}
button{font:inherit;font-weight:600;border:0;border-radius:999px;padding:12px 20px;cursor:pointer;margin-top:8px;width:100%}
.pay{background:#7E2A86;color:#fff}.decline{background:#eee;color:#2b2340}</style></head>
<body><main>
<p class="warn" role="note">محاكي ميسّر للتطوير المحلي فقط — لا تُخصم أي أموال. Local Moyasar test stub: no real payment.</p>
<h1>${esc(inv.description)}</h1>
<p>المبلغ: <strong dir="ltr">${amount} ${esc(inv.currency)}</strong></p>
${
  closed
    ? `<p role="status">هذه الفاتورة لم تعد قابلة للدفع (${esc(expired(inv) ? 'expired' : inv.status)}).</p>`
    : `<form method="post" action="/invoices/${inv.id}/pay"><button class="pay" type="submit">ادفع ببطاقة تجريبية</button></form>
<form method="post" action="/invoices/${inv.id}/decline"><button class="decline" type="submit">ارفض الدفع</button></form>`
}
${inv.back_url ? `<p><a href="${esc(inv.back_url)}">رجوع إلى المتجر</a></p>` : ''}
</main></body></html>`;
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', BASE);
    const parts = url.pathname.split('/').filter(Boolean);

    // ---------- the API ----------
    if (parts[0] === 'v1') {
      if (!authorised(req))
        return json(res, 401, { type: 'authentication_error', message: 'Invalid authorization credentials', errors: null });
      if (req.method === 'POST' && parts[1] === 'invoices' && parts.length === 2) {
        const b = await readBody(req);
        if (!Number.isInteger(b.amount) || b.amount < 100 || !b.currency || !b.description)
          return json(res, 400, { type: 'invalid_request', message: null, errors: { amount: ['invalid'] } });
        const id = randomUUID();
        const inv = {
          id,
          status: 'initiated',
          amount: b.amount,
          currency: b.currency,
          description: b.description,
          url: `${BASE}/invoices/${id}`,
          success_url: b.success_url ?? null,
          back_url: b.back_url ?? null,
          expired_at: b.expired_at ?? null,
          payments: [],
          created_at: new Date().toISOString(),
        };
        invoices.set(id, inv);
        return json(res, 201, inv);
      }
      const inv = parts[1] === 'invoices' ? invoices.get(parts[2]) : null;
      if (req.method === 'GET' && parts[1] === 'invoices' && parts.length === 3) {
        if (!inv) return json(res, 404, { type: 'record_not_found', message: 'not found', errors: null });
        if (inv.status === 'initiated' && expired(inv)) inv.status = 'expired';
        return json(res, 200, inv);
      }
      if (req.method === 'PUT' && parts[1] === 'invoices' && parts[3] === 'cancel') {
        if (!inv) return json(res, 404, { type: 'record_not_found', message: 'not found', errors: null });
        if (inv.status === 'initiated') inv.status = 'canceled';
        return json(res, 200, inv);
      }
      if (req.method === 'POST' && parts[1] === 'payments' && parts[3] === 'refund') {
        const owner = [...invoices.values()].find((i) => i.payments.some((p) => p.id === parts[2]));
        const p = owner?.payments.find((x) => x.id === parts[2]);
        if (!p || p.status !== 'paid')
          return json(res, 400, { type: 'invalid_request', message: 'not refundable', errors: null });
        p.status = 'refunded';
        p.refunded = p.amount;
        owner.status = 'refunded';
        void sendWebhook('payment_refunded', p);
        return json(res, 200, p);
      }
      return json(res, 404, { type: 'record_not_found', message: 'not found', errors: null });
    }

    // ---------- the hosted payment page ----------
    if (parts[0] === 'invoices' && parts[1]) {
      const inv = invoices.get(parts[1]);
      if (!inv) return html(res, 404, '<p>Invoice not found</p>');
      if (req.method === 'GET') return html(res, 200, page(inv));
      if (req.method === 'POST' && (parts[2] === 'pay' || parts[2] === 'decline')) {
        if (inv.status !== 'initiated' || expired(inv)) return html(res, 409, page(inv));
        const paid = parts[2] === 'pay';
        const payment = {
          id: randomUUID(),
          status: paid ? 'paid' : 'failed',
          amount: inv.amount,
          currency: inv.currency,
          invoice_id: inv.id,
          source: { type: 'creditcard', company: 'visa', number: '4111-11XX-XXXX-1111' },
        };
        inv.payments.push(payment);
        if (paid) inv.status = 'paid';
        void sendWebhook(paid ? 'payment_paid' : 'payment_failed', payment);
        const to = paid ? inv.success_url : inv.back_url;
        res.writeHead(303, { location: to ?? `${BASE}/invoices/${inv.id}` });
        return res.end();
      }
    }
    if (parts[0] === 'health') return json(res, 200, { status: 'ok' });
    return json(res, 404, { message: 'not found' });
  } catch (err) {
    console.error(err);
    return json(res, 500, { type: 'api_error', message: 'stub error', errors: null });
  }
});

server.listen(PORT, '127.0.0.1', () =>
  console.log(`Moyasar test stub on ${BASE} (webhooks → ${WEBHOOK_URL}${WEBHOOK_SECRET ? '' : ', disabled: no secret'})`),
);
