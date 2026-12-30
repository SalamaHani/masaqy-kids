import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

export const MAILPIT = process.env.MAILPIT_API_URL ?? 'http://localhost:48025';
export const PASSWORD = 'Strong-pass-2026';

export const uniqueEmail = (p: string) => `${p}-${randomUUID().slice(0, 8)}@test.local`;

/**
 * Each test looks like a different visitor IP to the gateway, so rate limits from
 * earlier runs never interfere. (Next.js forwards the right-most X-Forwarded-For entry.)
 */
export function useFreshIp() {
  test.beforeEach(async ({ page }) => {
    const octet = () => Math.floor(Math.random() * 250) + 1;
    await page.setExtraHTTPHeaders({ 'x-forwarded-for': `198.18.${octet()}.${octet()}` });
  });
}

export async function linkFromMail(to: string, subject: string): Promise<string> {
  for (let i = 0; i < 50; i++) {
    const list = (await (
      await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)
    ).json()) as { messages: { ID: string; Subject: string }[] };
    const hit = list.messages.find((m) => m.Subject.includes(subject));
    if (hit) {
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${hit.ID}`)).json()) as {
        Text: string;
      };
      const url = /(https?:\/\/\S+token=[A-Za-z0-9_-]+\S*)/.exec(msg.Text)?.[1];
      if (url) return url;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`no "${subject}" email for ${to}`);
}

export async function register(page: Page, email: string, name = 'سارة القحطاني') {
  await page.goto('/ar/register');
  await page.getByLabel('الاسم الكامل').fill(name);
  await page.getByLabel('البريد الإلكتروني').fill(email);
  await page.getByLabel('رقم الجوال').fill('0501234567');
  await page.getByRole('textbox', { name: 'كلمة المرور', exact: true }).fill(PASSWORD);
  await page.getByLabel('أعد كتابة كلمة المرور').fill(PASSWORD);
  await page.getByLabel('أوافق على شروط الاستخدام').check();
  await page.getByLabel('أوافق على سياسة الخصوصية وحماية بيانات الأطفال').check();
  await page.getByRole('button', { name: 'أنشئ الحساب' }).click();
}

export async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto('/ar/login');
  await page.getByLabel('البريد الإلكتروني').fill(email);
  await page.getByRole('textbox', { name: 'كلمة المرور', exact: true }).fill(password);
  await page.getByRole('button', { name: 'دخول' }).click();
}

export async function activate(page: Page, email: string) {
  await page.goto(await linkFromMail(email, 'فعّل حسابك'));
  await page.getByRole('button', { name: 'فعّل حسابي' }).click();
  await expect(page.getByRole('main').getByRole('status')).toContainText('تم تفعيل حسابك', {
    timeout: 20_000,
  });
}

/** A verified, signed-in parent. */
export async function signedInParent(page: Page, name = 'سارة القحطاني') {
  const email = uniqueEmail('parent');
  await register(page, email, name);
  await activate(page, email);
  await login(page, email);
  // signing in hashes the password (argon2), which is slow on a busy machine
  await expect(page).toHaveURL(/\/ar\/parent$/, { timeout: 20_000 });
  return email;
}

/** The first admin created by `pnpm db:seed` in the identity service (dev database). */
export function seededAdmin() {
  const env = readFileSync(join(__dirname, '../../../services/identity/.env'), 'utf8');
  const get = (k: string) => new RegExp(`^${k}=(.*)$`, 'm').exec(env)?.[1]?.trim() ?? '';
  return { email: get('SEED_ADMIN_EMAIL'), password: get('SEED_ADMIN_PASSWORD') };
}

export async function signInAdmin(page: Page) {
  const a = seededAdmin();
  await login(page, a.email, a.password);
  await expect(page).toHaveURL(/\/ar\/admin$/, { timeout: 20_000 });
}
