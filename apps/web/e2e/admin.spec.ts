import { expect, test, type Locator, type Page } from '@playwright/test';
import { signedInParent, signInAdmin, useFreshIp } from './helpers';

useFreshIp();

const main = (page: Page) => page.getByRole('main');

/** Opens a <details> without toggling it closed when it is already open. */
async function openDetails(details: Locator) {
  await details.evaluate((el) => ((el as HTMLDetailsElement).open = true));
}

test('an admin edits a page section and the public page shows it', async ({ page }) => {
  await signInAdmin(page);
  await page.getByRole('link', { name: 'صفحات الموقع' }).click();
  await page.getByRole('link', { name: 'تواصل معنا' }).click();

  // the contact page has one section; find it by position (its title changes when we save)
  const section = main(page).locator('details').first();
  await expect(section.locator('summary').first()).toContainText('يسعدنا تواصلك');
  await openDetails(section);
  const headingAr = section.getByRole('textbox', { name: 'بالعربية' }).first();
  await headingAr.fill('نسعد بتواصلكم دائمًا');
  await section.getByRole('button', { name: 'حفظ' }).click();
  await expect(section.getByRole('status')).toContainText('تم الحفظ');

  await page.goto('/ar/contact');
  await expect(page.getByRole('heading', { name: 'نسعد بتواصلكم دائمًا' })).toBeVisible();

  // put the seeded heading back
  await page.goto('/ar/admin/pages/contact');
  const again = main(page).locator('details').first();
  await expect(again.locator('summary').first()).toContainText('نسعد بتواصلكم دائمًا');
  await openDetails(again);
  await again.getByRole('textbox', { name: 'بالعربية' }).first().fill('يسعدنا تواصلك');
  await again.getByRole('button', { name: 'حفظ' }).click();
  await expect(again.getByRole('status')).toContainText('تم الحفظ');
});

test('an unsafe link is refused with a clear error', async ({ page }) => {
  await signInAdmin(page);
  await page.goto('/ar/admin/pages/home');
  const cta = main(page).locator('details').filter({ hasText: 'مركز التعلم الذكي' }).first();
  await cta.locator('summary').first().click();
  await cta.getByLabel('العنوان (مثل /programs أو https://...)').fill('javascript:alert(1)');
  await cta.getByRole('button', { name: 'حفظ' }).click();
  await expect(cta.getByRole('alert')).toContainText('لم يتم الحفظ');
  await expect(cta.getByRole('alert')).toContainText('internal path');
});

test('FAQ and contact details flow from the admin to the public pages', async ({ page }) => {
  // unique per run: a run that crashed half-way can never collide with the next one
  const question = `هل تقدمون برامج داخل المدرسة؟ (${Date.now()})`;
  await signInAdmin(page);
  await page.goto('/ar/admin/faq');
  await page.getByText('سؤال جديد').click();
  const form = main(page).locator('details').filter({ hasText: 'سؤال جديد' });
  await form.getByLabel('التصنيف').selectOption('PARTNERSHIPS');
  await form.getByLabel('السؤال · بالعربية').fill(question);
  await form.getByLabel('الإجابة · بالعربية').fill('نعم، نقدم برامج أسبوعية داخل المدرسة.');
  await form.getByLabel('منشور للزوار').check();
  await form.getByRole('button', { name: 'إضافة' }).click();
  await expect(form.getByRole('status')).toContainText('تم الحفظ');

  await page.goto('/ar/schools');
  await page.getByText(question).click();
  await expect(page.getByText('نعم، نقدم برامج أسبوعية داخل المدرسة.')).toBeVisible();

  await page.goto('/ar/admin/settings');
  await page.getByLabel('رقم الهاتف').fill('+966500000099');
  await page.getByRole('button', { name: 'حفظ' }).click();
  await expect(main(page).getByRole('status')).toContainText('تم الحفظ');
  await page.goto('/ar/contact');
  await expect(main(page).getByRole('link', { name: '+966500000099' })).toHaveAttribute(
    'href',
    'tel:+966500000099',
  );

  // clean up
  await page.goto('/ar/admin/settings');
  await page.getByLabel('رقم الهاتف').fill('');
  await page.getByRole('button', { name: 'حفظ' }).click();
  await expect(main(page).getByRole('status')).toBeVisible();
  await page.goto('/ar/admin/faq');
  const item = main(page).locator('li').filter({ hasText: question });
  await item.locator('summary').click();
  await item.getByRole('button', { name: 'حذف' }).click();
  await expect(main(page).getByText(question)).toHaveCount(0);
});

test('image library: upload a real image, refuse a fake one, delete', async ({ page }) => {
  await signInAdmin(page);
  await page.goto('/ar/admin/media');
  // a real 1x1 PNG
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64',
  );
  await page
    .getByLabel('ملف الصورة')
    .setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: png });
  await page.getByLabel('وصف الصورة بالعربية (لقارئات الشاشة)').fill('صورة اختبار تلقائي');
  await page.getByRole('button', { name: 'ارفع الصورة' }).click();
  await expect(main(page).getByRole('status').first()).toContainText('تم رفع الصورة');
  const card = main(page).locator('li').filter({ hasText: 'صورة اختبار تلقائي' });
  await expect(card.getByRole('img', { name: 'صورة اختبار تلقائي' })).toBeVisible();
  const src = await card.getByRole('img').getAttribute('src');
  const served = await page.request.get(src!);
  expect(served.headers()['content-type']).toBe('image/png');

  // HTML pretending to be a PNG
  await page.getByLabel('ملف الصورة').setInputFiles({
    name: 'evil.png',
    mimeType: 'image/png',
    buffer: Buffer.from('<script>alert(1)</script>'),
  });
  await page.getByLabel('وصف الصورة بالعربية (لقارئات الشاشة)').fill('مزيفة');
  await page.getByRole('button', { name: 'ارفع الصورة' }).click();
  await expect(main(page).getByRole('alert').first()).toContainText(
    'نقبل صور PNG أو JPEG أو WebP فقط',
  );

  await card.getByRole('button', { name: 'حذف' }).click();
  await expect(main(page).locator('li').filter({ hasText: 'صورة اختبار تلقائي' })).toHaveCount(0);
});

test('a visitor sends a contact message; the team follows it up', async ({ page }) => {
  const marker = `رسالة اختبار ${Date.now()}`;
  await page.goto('/ar/contact');
  await page.getByLabel('الاسم').fill('سارة');
  await page.getByLabel('البريد الإلكتروني').fill('sara@test.local');
  await page.getByLabel('نوع الاستفسار').selectOption('REGISTRATION');
  await page.getByLabel('رسالتك').fill(`${marker}: كيف أسجل طفلي؟`);
  await page.getByRole('button', { name: 'أرسل الرسالة' }).click();
  await expect(main(page).getByRole('status')).toHaveText(
    'وصلتنا رسالتك. سيتواصل معك فريقنا قريبًا.',
  );

  await signInAdmin(page);
  await page.getByRole('link', { name: 'رسائل التواصل' }).click();
  await page.getByRole('link', { name: /سارة/ }).first().click();
  await expect(page.getByText(marker)).toBeVisible();
  await page.getByLabel('الحالة').selectOption('IN_PROGRESS');
  await page.getByLabel('ملاحظات داخلية (لا يراها المرسل)').fill('تم الرد عبر البريد');
  await page.getByRole('button', { name: 'حدّث الطلب' }).click();
  await expect(main(page).getByRole('status')).toContainText('تم الحفظ');
});

test('the partnership form checks its fields, then reaches the team', async ({ page }) => {
  const school = `مدرسة الاختبار ${Date.now()}`;
  await page.goto('/ar/schools');
  await page.getByLabel('اسم المدرسة أو الحضانة').fill(school);
  await page.getByLabel('المدينة').fill('جدة');
  await page.getByLabel('اسم مسؤول التواصل').fill('أ. هند');
  await page.getByLabel('رقم الهاتف').fill('0551234567');
  await page.getByLabel('البريد الإلكتروني').fill('hind@school.test');
  await page.getByLabel('عدد الأطفال التقريبي').fill('80');
  await page.getByLabel('نوع البرنامج المطلوب').fill('الروبوتات');
  await page.getByLabel('تفاصيل الطلب').fill('نرغب في برنامج روبوتات للصف الخامس.');
  await page.getByRole('button', { name: 'أرسل الطلب' }).click();
  await expect(main(page).getByText('اختر فئة عمرية واحدة على الأقل.')).toBeVisible();
  await expect(page.getByLabel('اسم المدرسة أو الحضانة')).toHaveValue(school);

  await page.getByLabel('10 إلى 12 سنة').check();
  await page.getByRole('button', { name: 'أرسل الطلب' }).click();
  await expect(main(page).getByRole('status')).toContainText('وصلتنا رسالتك');

  await signInAdmin(page);
  await page.goto('/ar/admin/partnerships?status=NEW');
  await page.getByRole('link', { name: new RegExp(school) }).click();
  await expect(page.getByText('+966551234567')).toBeVisible(); // stored in international format
});

test('parents cannot open the admin area', async ({ page }) => {
  await signedInParent(page);
  await page.goto('/ar/admin');
  await expect(page).toHaveURL(/\/ar\/account$/);
  await page.goto('/ar/admin/messages');
  await expect(page).toHaveURL(/\/ar\/account$/);
});
