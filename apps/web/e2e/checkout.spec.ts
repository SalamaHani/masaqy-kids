import { expect, test, type Page } from '@playwright/test';
import { signedInParent, signInAdmin, useFreshIp } from './helpers';

useFreshIp();

const main = (page: Page) => page.getByRole('main');
const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

async function addChild(page: Page, name: string, age: number) {
  await page.goto('/ar/parent/children/new');
  await page.getByLabel('الاسم الأول أو اسم التدليل').fill(name);
  await page.getByLabel('سنة الميلاد').selectOption(String(new Date().getFullYear() - age));
  await page.getByLabel('الروبوتات').check();
  await page.getByRole('img', { name: 'باندا' }).click();
  await page.getByRole('button', { name: 'أضف الطفل' }).click();
  await expect(page).toHaveURL(/\/pin\?new=1$/, { timeout: 20_000 });
}

test('a parent registers and pays online; the admin refunds; a declined payment is cancelled', async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const adminCtx = await browser.newContext();
  const parentCtx = await browser.newContext();
  const admin = await adminCtx.newPage();
  const parent = await parentCtx.newPage();
  const stamp = Date.now().toString(36);
  const courseName = `روبوت يمشي ${stamp}`;

  // --- the admin publishes a paid course with an open group
  await signInAdmin(admin);
  await admin.goto('/ar/admin/courses/new');
  let form = main(admin).locator('form').first();
  await form
    .getByRole('combobox', { name: 'البرنامج' })
    .selectOption({ label: 'مدرسة الروبوتات الذكية' });
  await form.getByRole('textbox', { name: /العنوان في الرابط/ }).fill(`e2e-pay-${stamp}`);
  await form.getByRole('textbox', { name: 'بالعربية' }).nth(0).fill(courseName);
  await form.getByRole('textbox', { name: 'بالعربية' }).nth(1).fill('نبني روبوتًا يمشي.');
  await form.getByRole('textbox', { name: /السعر بالريال/ }).fill('450.50');
  await form.getByRole('checkbox', { name: 'منشور للزوار' }).check();
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect(admin).toHaveURL(/\/ar\/admin\/courses\/[0-9a-f-]{36}\?created=1$/, {
    timeout: 20_000,
  });
  await main(admin).getByRole('link', { name: 'مجموعات هذه الدورة' }).click();
  await main(admin).getByRole('link', { name: 'مجموعة جديدة' }).click();
  form = main(admin).locator('form').first();
  await form.getByRole('checkbox', { name: 'منشورة للزوار' }).check();
  await form.getByLabel('أول يوم ممكن').fill(inDays(7));
  await form.getByRole('spinbutton', { name: 'عدد الجلسات' }).fill('2');
  await form.getByRole('checkbox', { name: 'الأحد' }).check();
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect(admin).toHaveURL(/\/ar\/admin\/cohorts\/[0-9a-f-]{36}\?created=1$/, {
    timeout: 20_000,
  });
  const cohortUrl = admin.url().split('?')[0]!;

  // --- 1–3: a signed-in parent with two children opens the course page
  await signedInParent(parent);
  await addChild(parent, 'يزن', 8);
  await addChild(parent, 'سما', 8);
  await parent.goto(`/ar/courses/e2e-pay-${stamp}`);
  await main(parent).getByRole('link', { name: 'سجّل طفلك في هذه المجموعة' }).click();
  await expect(parent).toHaveURL(/\/ar\/parent\/enroll\/[0-9a-f-]{36}$/);

  // --- 4–6: choose the child, review, accept the terms
  await expect(main(parent)).toContainText(courseName);
  await main(parent).getByRole('button', { name: /انتقل إلى الدفع/ }).click();
  await expect(main(parent).getByRole('alert')).toContainText('اختر الطفل.');
  await main(parent).getByRole('radio', { name: /يزن/ }).check();
  await main(parent).getByRole('button', { name: /انتقل إلى الدفع/ }).click();
  await expect(main(parent).getByRole('alert')).toContainText('وافق على الشروط أولًا.');
  await main(parent).getByRole('checkbox', { name: /أوافق على شروط الاستخدام/ }).check();

  // --- 7–8: the payment page (the local Moyasar stand-in), then pay
  await main(parent).getByRole('button', { name: /انتقل إلى الدفع/ }).click();
  await expect(parent).toHaveURL(/localhost:4099\/invoices\//, { timeout: 20_000 });
  await expect(parent.getByText('450.50 SAR')).toBeVisible();
  await parent.getByRole('button', { name: 'ادفع ببطاقة تجريبية' }).click();

  // --- 9–10: back on our site: confirmed, with a receipt
  await expect(parent).toHaveURL(/\/ar\/parent\/orders\/[0-9a-f-]{36}\?from=checkout$/, {
    timeout: 20_000,
  });
  await expect(main(parent).getByText('تم! أضفنا الدورة إلى حساب يزن.')).toBeVisible({
    timeout: 20_000,
  });
  await expect(main(parent).getByRole('heading', { name: 'إيصال دفع' })).toBeVisible();
  await expect(main(parent).getByText(/^MK-\d{4}-\d{6}$/)).toBeVisible();
  const paidOrderUrl = parent.url().split('?')[0]!;

  // the place is real: the admin sees the child, paid online
  await admin.goto(cohortUrl);
  const enrolled = main(admin).getByRole('region', { name: /الأطفال في هذه المجموعة/ });
  await expect(enrolled).toContainText('يزن');
  await expect(enrolled).toContainText('دفع إلكتروني');

  // the same child cannot be registered twice
  await parent.goto(`/ar/courses/e2e-pay-${stamp}`);
  await main(parent).getByRole('link', { name: 'سجّل طفلك في هذه المجموعة' }).click();
  await main(parent).getByRole('radio', { name: /يزن/ }).check();
  await main(parent).getByRole('checkbox', { name: /أوافق على شروط الاستخدام/ }).check();
  await main(parent).getByRole('button', { name: /انتقل إلى الدفع/ }).click();
  await expect(main(parent).getByRole('alert')).toContainText('طفلك مسجّل في هذه المجموعة من قبل.');

  // --- a declined payment: back to a pending order, which the parent cancels
  await main(parent).getByRole('radio', { name: /سما/ }).check();
  await main(parent).getByRole('button', { name: /انتقل إلى الدفع/ }).click();
  await expect(parent).toHaveURL(/localhost:4099\/invoices\//, { timeout: 20_000 });
  await parent.getByRole('button', { name: 'ارفض الدفع' }).click();
  await expect(parent).toHaveURL(/\/ar\/parent\/orders\/[0-9a-f-]{36}$/, { timeout: 20_000 });
  await expect(main(parent).getByText('لم يكتمل الدفع بعد.')).toBeVisible();
  await expect(main(parent).getByRole('link', { name: 'أكمل الدفع' })).toBeVisible();
  await main(parent).getByRole('button', { name: 'ألغِ الطلب' }).click();
  await expect(main(parent).getByText('أُلغي هذا الطلب.')).toBeVisible({ timeout: 20_000 });

  // --- the admin refunds the paid order; the parent sees it
  await admin.goto(`/ar/admin/payments?status=PAID&q=${encodeURIComponent(courseName)}`);
  const row = main(admin).getByRole('listitem').filter({ hasText: 'يزن' }).first();
  await row.getByText('استرد المبلغ').first().click();
  await row.getByLabel('سبب الاسترداد').fill('طلب ولي الأمر');
  await row.getByRole('button', { name: 'استرد المبلغ' }).click();
  await expect(row.getByRole('status')).toContainText('تم الاسترداد');

  await parent.goto(paidOrderUrl);
  await expect(main(parent).getByText('استرددنا المبلغ.')).toBeVisible();
  await parent.goto('/ar/parent/orders');
  await expect(main(parent).getByRole('link', { name: new RegExp(courseName) })).toHaveCount(2);

  await adminCtx.close();
  await parentCtx.close();
});
