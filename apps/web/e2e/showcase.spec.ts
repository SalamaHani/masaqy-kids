import { expect, test, type Page } from '@playwright/test';
import { login, signedInParent, signInAdmin, useFreshIp } from './helpers';

useFreshIp();

const main = (page: Page) => page.getByRole('main');
const PIN = ['قطة', 'صاروخ', 'شمس', 'قطة'];
const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
/** A well-formed 4x3 PNG (plum pixels). */
const tinyPng = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000040000000308020000003b9639910000001049444154789c63a8d36a8323069c1c0013e20e29d1006cef0000000049454e44ae426082',
  'hex',
);

test('a certificate and a gallery project, from the lesson to the public page and back', async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const parentCtx = await browser.newContext();
  const adminCtx = await browser.newContext();
  const visitorCtx = await browser.newContext();
  const parent = await parentCtx.newPage();
  const admin = await adminCtx.newPage();
  const visitor = await visitorCtx.newPage();
  const stamp = Date.now().toString(36);
  const projectTitle = `مصباح الممر ${stamp}`;

  // --- a parent adds a child, chooses the certificate name, allows publishing work only
  const parentEmail = await signedInParent(parent);
  await parent.getByRole('link', { name: 'أضف طفلًا' }).first().click();
  await parent.getByLabel('الاسم الأول أو اسم التدليل').fill('نورة');
  await parent.getByLabel('سنة الميلاد').selectOption(String(new Date().getFullYear() - 10));
  await parent.getByLabel('الروبوتات').check();
  await parent.getByRole('img', { name: 'باندا' }).click();
  await parent.getByRole('button', { name: 'أضف الطفل' }).click();
  await expect(parent).toHaveURL(/\/pin\?new=1$/, { timeout: 20_000 });
  const childBase = parent.url().replace(/\/pin\?new=1$/, '');
  const username = (await parent.locator('span[dir="ltr"]').first().textContent())!.trim();
  for (const n of PIN) await parent.getByRole('button', { name: n, exact: true }).click();
  await parent.getByRole('button', { name: 'احفظ كلمة الصور' }).click();
  await expect(main(parent).getByRole('status')).toContainText('تم حفظ كلمة الصور', {
    timeout: 15_000,
  });

  await parent.goto(childBase);
  await main(parent).getByLabel('الاسم على الشهادات').fill('نورة سعد العتيبي');
  await main(parent).getByRole('button', { name: 'حفظ' }).click();
  await expect(main(parent).getByRole('status')).toBeVisible();
  await parent.goto(`${childBase}/privacy`);
  await main(parent)
    .getByRole('checkbox', { name: /نشر أعمال الطفل/ })
    .check();
  await main(parent).getByRole('button', { name: 'احفظ اختياراتي' }).click();
  await expect(main(parent).getByText('تم حفظ اختياراتك.')).toBeVisible();

  // --- the admin: a course with one lesson, a group, the child enrolled
  await signInAdmin(admin);
  await admin.goto('/ar/admin/courses/new');
  let form = main(admin).locator('form').first();
  await form
    .getByRole('combobox', { name: 'البرنامج' })
    .selectOption({ label: 'مدرسة المنازل الذكية' });
  await form.getByRole('textbox', { name: /العنوان في الرابط/ }).fill(`e2e-cert-${stamp}`);
  await form.getByRole('textbox', { name: 'بالعربية' }).nth(0).fill(`بيت ذكي ${stamp}`);
  await form.getByRole('textbox', { name: 'بالعربية' }).nth(1).fill('نصنع مصباحًا ذكيًا.');
  await form.getByRole('textbox', { name: /السعر بالريال/ }).fill('0');
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect(admin).toHaveURL(/\/ar\/admin\/courses\/[0-9a-f-]{36}\?created=1$/, {
    timeout: 20_000,
  });
  const courseUrl = admin.url().split('?')[0]!;
  await main(admin).getByRole('link', { name: 'الدروس والوحدات' }).click();
  await main(admin).getByLabel('عنوان الوحدة · بالعربية').last().fill('المصباح');
  await main(admin).getByRole('button', { name: 'أضف الوحدة' }).click();
  await main(admin).getByRole('link', { name: 'درس جديد' }).click();
  form = main(admin).locator('form').first();
  await form.getByRole('textbox', { name: 'بالعربية' }).nth(0).fill('كيف يعمل الحساس؟');
  await form.getByRole('textbox', { name: 'بالعربية' }).nth(1).fill('الحساس يشعر بالحركة.');
  await form.getByRole('checkbox', { name: 'منشور للأطفال المسجلين' }).check();
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect(admin).toHaveURL(/\/ar\/admin\/lessons\/[0-9a-f-]{36}\?created=1$/, {
    timeout: 20_000,
  });

  await admin.goto(courseUrl);
  await main(admin).getByRole('link', { name: 'مجموعات هذه الدورة' }).click();
  await main(admin).getByRole('link', { name: 'مجموعة جديدة' }).click();
  form = main(admin).locator('form').first();
  await form.getByLabel('أول يوم ممكن').fill(inDays(1));
  await form.getByRole('spinbutton', { name: 'عدد الجلسات' }).fill('2');
  await form.getByRole('checkbox', { name: 'الأحد' }).check();
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect(admin).toHaveURL(/\/ar\/admin\/cohorts\/[0-9a-f-]{36}\?created=1$/, {
    timeout: 20_000,
  });
  const cohortUrl = admin.url().split('?')[0]!;
  const enroll = main(admin).getByRole('region', { name: /الأطفال في هذه المجموعة/ });
  await enroll.getByLabel('بريد ولي الأمر').fill(parentEmail);
  await enroll.getByRole('button', { name: 'ابحث' }).click();
  await main(admin).getByRole('button', { name: 'سجّل الطفل' }).click();
  await expect(main(admin).getByText('تم تسجيل الطفل.')).toBeVisible();

  // --- the child finishes the lesson and sends a project
  await parent.getByRole('button', { name: 'تسجيل الخروج' }).click();
  await parent.goto('/ar/kids/login');
  await parent.getByLabel('اسم الدخول').fill(username);
  for (const n of PIN) await parent.getByRole('button', { name: n, exact: true }).click();
  await parent.getByRole('button', { name: 'ادخل' }).click();
  await expect(parent).toHaveURL(/\/ar\/kids$/, { timeout: 20_000 });
  await main(parent).getByRole('link', { name: 'ابدأ أول درس' }).click();
  await main(parent).getByRole('button', { name: 'أنهيت الدرس' }).click();
  await expect(main(parent).getByText('أحسنت! أنهيت كل الدروس.')).toBeVisible();

  await parent.goto('/ar/kids/projects');
  await main(parent).getByLabel('اسم المشروع').fill(projectTitle);
  await main(parent).getByLabel('المجال').selectOption('INVENTIONS');
  await main(parent).getByLabel('ماذا صنعت؟ وكيف يعمل؟').fill('يضيء عندما يمر أحد في الممر.');
  await main(parent)
    .locator('input[type="file"]')
    .setInputFiles({ name: 'lamp.png', mimeType: 'image/png', buffer: tinyPng });
  await expect(main(parent).getByRole('button', { name: 'احذف الصورة' })).toBeVisible({
    timeout: 20_000,
  });
  await main(parent).getByRole('button', { name: 'أرسل المشروع للمراجعة' }).click();
  await expect(main(parent).getByText('أرسلنا مشروعك للمراجعة.')).toBeVisible();
  await expect(main(parent).getByText('بانتظار المراجعة').first()).toBeVisible();

  // --- the admin issues the certificate from the group report and approves the project
  await admin.goto(cohortUrl);
  await main(admin).getByRole('link', { name: 'الحضور وتقرير المجموعة' }).click();
  const row = main(admin).getByRole('row', { name: /نورة/ });
  await row.getByRole('button', { name: 'أصدر الشهادة' }).click();
  // once issued, the button in the row becomes the link to the PDF
  const pdfLink = main(admin)
    .getByRole('row', { name: /نورة/ })
    .getByRole('link', { name: /افتح الشهادة/ });
  await expect(pdfLink).toBeVisible({ timeout: 20_000 });
  const code = (await pdfLink.locator('span[dir="ltr"]').textContent())!.trim();
  expect(code).toMatch(/^MK-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  const pdf = await admin.request.get((await pdfLink.getAttribute('href'))!);
  expect(pdf.headers()['content-type']).toBe('application/pdf');
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');

  await admin.goto('/ar/admin/gallery');
  await main(admin)
    .getByRole('link', { name: new RegExp(projectTitle) })
    .click();
  await expect(main(admin).getByText('نشر الأعمال: موافق')).toBeVisible();
  await main(admin).getByRole('button', { name: 'وافق وانشر' }).click();
  await expect(main(admin).getByRole('status')).toContainText('نُشر المشروع.');

  // --- a visitor sees the project (without the child's name) and verifies the certificate
  await visitor.goto('/ar/projects?field=INVENTIONS');
  const card = main(visitor).getByRole('link', { name: new RegExp(projectTitle) });
  await expect(card).toBeVisible();
  await expect(card).not.toContainText('نورة');
  await card.click();
  await expect(main(visitor).getByRole('heading', { level: 1 })).toHaveAccessibleName(projectTitle);
  const photo = main(visitor).getByRole('img', { name: new RegExp(projectTitle) });
  await expect(photo).toBeVisible();

  await visitor.goto('/ar/verify');
  await main(visitor).getByLabel('رمز التحقق').fill(code.toLowerCase());
  await main(visitor).getByRole('button', { name: 'تحقّق' }).click();
  await expect(main(visitor).getByRole('status').first()).toContainText('شهادة صحيحة');
  await expect(main(visitor)).not.toContainText('نورة سعد');
  await main(visitor).getByLabel('اكتب الاسم كما في الشهادة').fill('نوره سعد العتيبي');
  await main(visitor).getByRole('button', { name: 'طابِق الاسم' }).click();
  await expect(main(visitor).getByText('الاسم مطابق للشهادة.')).toBeVisible();

  // --- the child sees the certificate; the parent withdraws consent and the project disappears
  await parent.goto('/ar/kids');
  await expect(main(parent).getByRole('link', { name: /افتح الشهادة/ })).toBeVisible();

  // the parent takes the device back (this also closes the kids session on it)
  const parentAgain = await parentCtx.newPage();
  await login(parentAgain, parentEmail);
  await expect(parentAgain).toHaveURL(/\/ar\/parent$/);
  await parentAgain.goto(`${childBase}/work`);
  await expect(main(parentAgain).getByRole('link', { name: 'نزّل الشهادة (PDF)' })).toBeVisible();
  await expect(main(parentAgain).getByText('يظهر الآن في معرض المشاريع')).toBeVisible();

  await parentAgain.goto(`${childBase}/privacy`);
  await main(parentAgain)
    .getByRole('checkbox', { name: /نشر أعمال الطفل/ })
    .uncheck();
  await main(parentAgain).getByRole('button', { name: 'احفظ اختياراتي' }).click();
  await expect(main(parentAgain).getByText('تم حفظ اختياراتك.')).toBeVisible();

  await visitor.goto('/ar/projects?field=INVENTIONS');
  await expect(main(visitor).getByRole('link', { name: new RegExp(projectTitle) })).toHaveCount(0);
  await parentAgain.goto(`${childBase}/work`);
  await expect(main(parentAgain).getByText('مخفي: لم توافق على نشر الأعمال')).toBeVisible();

  await parentCtx.close();
  await adminCtx.close();
  await visitorCtx.close();
});
