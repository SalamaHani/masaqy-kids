import { expect, test } from '@playwright/test';
import { MAILPIT, signedInParent, signInAdmin, useFreshIp } from './helpers';

useFreshIp();

async function mailCount(to: string, subject: string): Promise<number> {
  const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
  const list = (await res.json()) as { messages: { Subject: string }[] };
  return list.messages.filter((m) => m.Subject.includes(subject)).length;
}

test('a parent opens a support ticket, the team answers, the parent reads it and replies', async ({
  page,
  browser,
}) => {
  const email = await signedInParent(page);
  const subject = `لا أستطيع رؤية الدرس ${Date.now()}`;

  await page.getByRole('link', { name: 'الدعم الفني' }).first().click();
  await expect(page.getByText('لا توجد طلبات دعم بعد.')).toBeVisible();
  await page.getByLabel('الموضوع').fill(subject);
  await page.getByLabel('نوع الطلب').selectOption('LEARNING');
  await page
    .getByLabel('اكتب سؤالك أو المشكلة بالتفصيل')
    .fill('صفحة الدرس الثالث لا تفتح عند ابنتي.');
  await page.getByRole('button', { name: 'أرسل الطلب' }).click();
  await expect(page).toHaveURL(/\/ar\/parent\/support\/[0-9a-f-]{36}$/);
  const ticketUrl = page.url();
  await expect(page.getByText('بانتظار الفريق')).toBeVisible();

  // the team answers from the admin area
  const staff = await browser.newPage();
  await signInAdmin(staff);
  await staff.getByRole('link', { name: 'طلبات الدعم' }).click();
  await staff.getByRole('link', { name: subject }).click();
  await expect(staff.getByText('صفحة الدرس الثالث لا تفتح عند ابنتي.')).toBeVisible();
  await staff.getByLabel('ردّ الفريق').fill('شكرًا لك، أصلحنا رابط الدرس. جرّبي الآن من فضلك.');
  await staff.getByRole('button', { name: 'أرسل الرد' }).click();
  await expect(staff.getByText('شكرًا لك، أصلحنا رابط الدرس.')).toBeVisible();
  await staff.close();

  // the parent sees the answer in the account and gets an email
  await page.goto(ticketUrl);
  await expect(page.getByText('شكرًا لك، أصلحنا رابط الدرس.')).toBeVisible();
  await expect(page.getByText('تمّ الرد')).toBeVisible();
  await expect.poll(() => mailCount(email, 'ردّ فريق الدعم على طلبك'), { timeout: 20_000 }).toBe(1);

  await page.getByLabel('ردّك').fill('نجح الآن، شكرًا!');
  await page.getByRole('button', { name: 'أرسل الرد' }).click();
  await expect(page.getByText('نجح الآن، شكرًا!')).toBeVisible();
  await expect(page.getByText('بانتظار الفريق')).toBeVisible();
});

test('the admin dashboard shows indicators and reports export as CSV', async ({ page }) => {
  await signInAdmin(page);
  await expect(page.getByRole('heading', { name: 'المؤشرات' })).toBeVisible();
  await expect(page.getByText('أولياء الأمور', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'تنبيهات تحتاج متابعة' })).toBeVisible();

  await page.getByRole('link', { name: 'كل التقارير' }).click();
  await expect(page).toHaveURL(/\/ar\/admin\/reports$/);
  for (const h of [
    'الحسابات',
    'التسجيلات والتقدم',
    'الحضور',
    'المدفوعات',
    'المركز الذكي',
    'الرسائل',
  ])
    await expect(page.getByRole('heading', { name: h, exact: true })).toBeVisible();
  await expect(page.getByText('غير متاح لك')).toHaveCount(0);

  await page.getByLabel('من').fill('2026-01-01');
  await page.getByLabel('إلى').fill('2026-06-30');
  await page.getByRole('button', { name: 'اعرض' }).click();
  await expect(page.getByText('الفترة: 2026-01-01 – 2026-06-30')).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'تنزيل CSV' }).click(),
  ]);
  const csv = await (await download.createReadStream()).toArray();
  const text = Buffer.concat(csv).toString('utf8');
  expect(text.startsWith('﻿section,item,value')).toBe(true);
  expect(text).toContain('period,from,2026-01-01');
  expect(text).toContain('accounts,parents,');
  expect(text).not.toMatch(/@/);
});

test('a parent cannot open the reports', async ({ page }) => {
  await signedInParent(page);
  const res = await page.request.get('/api/admin/reports/csv?lang=ar');
  expect(res.status()).toBe(403);
});
