import { expect, test, type Page } from '@playwright/test';
import { signedInParent, signInAdmin, useFreshIp } from './helpers';

useFreshIp();

const main = (page: Page) => page.getByRole('main');
const PIN = ['قطة', 'صاروخ', 'شمس', 'قطة'];
const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const tinyPdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'latin1');

test('admin builds lessons and enrolls a child; the child learns and finishes the course', async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const parentCtx = await browser.newContext();
  const adminCtx = await browser.newContext();
  const parent = await parentCtx.newPage();
  const admin = await adminCtx.newPage();

  // --- a parent adds a child with a picture PIN
  const parentEmail = await signedInParent(parent);
  await parent.getByRole('link', { name: 'أضف طفلًا' }).first().click();
  await parent.getByLabel('الاسم الأول أو اسم التدليل').fill('ريم');
  await parent.getByLabel('سنة الميلاد').selectOption(String(new Date().getFullYear() - 8));
  await parent.getByLabel('الروبوتات').check();
  await parent.getByRole('img', { name: 'باندا' }).click();
  await parent.getByRole('button', { name: 'أضف الطفل' }).click();
  await expect(parent).toHaveURL(/\/pin\?new=1$/);
  const username = (await parent.locator('span[dir="ltr"]').first().textContent())!.trim();
  for (const n of PIN) await parent.getByRole('button', { name: n, exact: true }).click();
  await parent.getByRole('button', { name: 'احفظ كلمة الصور' }).click();
  // PIN hashing is slow on purpose (argon2id); allow for a cold service
  await expect(main(parent).getByRole('status')).toContainText('تم حفظ كلمة الصور', {
    timeout: 15_000,
  });

  // --- the admin creates a course
  const slug = `e2e-learn-${Date.now().toString(36)}`;
  await signInAdmin(admin);
  await admin.goto('/ar/admin/courses/new');
  let form = main(admin).locator('form').first();
  await form
    .getByRole('combobox', { name: 'البرنامج' })
    .selectOption({ label: 'مدرسة البرمجة الاحترافية' });
  await form.getByRole('textbox', { name: /العنوان في الرابط/ }).fill(slug);
  await form.getByRole('textbox', { name: 'بالعربية' }).nth(0).fill('أول برنامج لي');
  await form.getByRole('textbox', { name: 'بالعربية' }).nth(1).fill('يكتب الطفل أول برنامج له.');
  await form.getByRole('textbox', { name: /السعر بالريال/ }).fill('200');
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect(admin).toHaveURL(/\/ar\/admin\/courses\/[0-9a-f-]{36}\?created=1$/);
  const courseUrl = admin.url().split('?')[0]!;

  // --- a module with a reading lesson and a worksheet
  await main(admin).getByRole('link', { name: 'الدروس والوحدات' }).click();
  await main(admin).getByLabel('عنوان الوحدة · بالعربية').last().fill('لنبدأ');
  await main(admin).getByRole('button', { name: 'أضف الوحدة' }).click();
  await expect(main(admin).getByRole('heading', { name: '1. لنبدأ' })).toBeVisible();

  await main(admin).getByRole('link', { name: 'درس جديد' }).click();
  form = main(admin).locator('form').first();
  await form.getByRole('textbox', { name: 'بالعربية' }).nth(0).fill('ما هو البرنامج؟');
  await form
    .getByRole('textbox', { name: 'بالعربية' })
    .nth(1)
    .fill('البرنامج أوامر نكتبها للحاسوب بالترتيب.');
  await form.getByRole('checkbox', { name: 'منشور للأطفال المسجلين' }).check();
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect(admin).toHaveURL(/\/ar\/admin\/lessons\/[0-9a-f-]{36}\?created=1$/);

  await main(admin).getByRole('link', { name: 'كل الدروس' }).click();
  await main(admin).getByRole('link', { name: 'درس جديد' }).click();
  form = main(admin).locator('form').first();
  await form.getByRole('combobox', { name: 'نوع الدرس' }).selectOption('FILE');
  await form.getByRole('textbox', { name: 'بالعربية' }).nth(0).fill('ورقة العمل');
  await form
    .getByLabel('ارفع ملفًا جديدًا')
    .setInputFiles({ name: 'ورقة.pdf', mimeType: 'application/pdf', buffer: tinyPdf });
  await expect(form.getByText('تم رفع الملف.')).toBeVisible();
  await form.getByRole('checkbox', { name: 'منشور للأطفال المسجلين' }).check();
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect(admin).toHaveURL(/\/ar\/admin\/lessons\/[0-9a-f-]{36}\?created=1$/);

  // --- a group, and the child enrolled by the parent's email
  await admin.goto(courseUrl);
  await main(admin).getByRole('link', { name: 'مجموعات هذه الدورة' }).click();
  await main(admin).getByRole('link', { name: 'مجموعة جديدة' }).click();
  form = main(admin).locator('form').first();
  await form.getByLabel('أول يوم ممكن').fill(inDays(1));
  await form.getByRole('spinbutton', { name: 'عدد الجلسات' }).fill('2');
  await form.getByRole('checkbox', { name: 'الأحد' }).check();
  await form.getByRole('checkbox', { name: 'الأربعاء' }).check();
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect(admin).toHaveURL(/\/ar\/admin\/cohorts\/[0-9a-f-]{36}\?created=1$/);

  const enroll = main(admin).getByRole('region', { name: /الأطفال في هذه المجموعة/ });
  await enroll.getByLabel('بريد ولي الأمر').fill(parentEmail);
  await enroll.getByRole('button', { name: 'ابحث' }).click();
  await main(admin)
    .getByRole('region', { name: /الأطفال في هذه المجموعة/ })
    .getByRole('button', { name: 'سجّل الطفل' })
    .click();
  await expect(main(admin).getByText('تم تسجيل الطفل.')).toBeVisible();
  await expect(
    main(admin).getByRole('region', { name: /الأطفال في هذه المجموعة \(1\)/ }),
  ).toContainText('ريم');

  // --- the child signs in and learns
  await parent.getByRole('button', { name: 'تسجيل الخروج' }).click();
  await parent.goto('/ar/kids/login');
  await parent.getByLabel('اسم الدخول').fill(username);
  for (const n of PIN) await parent.getByRole('button', { name: n, exact: true }).click();
  await parent.getByRole('button', { name: 'ادخل' }).click();
  await expect(parent).toHaveURL(/\/ar\/kids$/);
  await expect(main(parent).getByRole('heading', { name: 'أول برنامج لي' })).toBeVisible();
  await expect(main(parent).getByText('أنهيت 0 من 2 دروس')).toBeVisible();

  await main(parent).getByRole('link', { name: 'ابدأ أول درس' }).click();
  await expect(main(parent).getByRole('heading', { level: 1 })).toHaveText('ما هو البرنامج؟');
  await expect(main(parent).getByText('البرنامج أوامر نكتبها للحاسوب بالترتيب.')).toBeVisible();
  await main(parent).getByRole('button', { name: 'أنهيت الدرس' }).click();

  // straight on to the worksheet; the file streams through our own origin only
  await expect(main(parent).getByRole('heading', { level: 1 })).toHaveText('ورقة العمل');
  const fileLink = main(parent).getByRole('link', { name: /افتح الملف/ });
  const href = (await fileLink.getAttribute('href'))!;
  expect(href).toMatch(/^\/api\/learn\/files\/[0-9a-f-]{36}$/);
  const file = await parent.request.get(href);
  expect(file.status()).toBe(200);
  expect(file.headers()['content-type']).toBe('application/pdf');
  await main(parent).getByRole('button', { name: 'أنهيت الدرس' }).click();

  await expect(parent).toHaveURL(new RegExp(`/ar/kids/learn/${slug}\\?finished=1$`));
  await expect(main(parent).getByText('أحسنت! أنهيت كل الدروس.')).toBeVisible();
  await expect(main(parent).getByText('أنهيت 2 من 2 دروس')).toBeVisible();

  // the dashboard shows the numbers and the first achievements
  await main(parent).getByRole('link', { name: 'دوراتي' }).click();
  await expect(parent).toHaveURL(/\/ar\/kids$/);
  const stats = main(parent).getByRole('region', { name: 'أرقامي' });
  await expect(stats.getByRole('definition').first()).toHaveText('2');
  await expect(main(parent).getByText('حصلت على 2 من 7')).toBeVisible(); // first step + first course
  await main(parent).getByRole('link', { name: 'كل الإنجازات' }).click();
  await expect(main(parent).getByRole('heading', { level: 1 })).toHaveText('إنجازاتي');
  await expect(main(parent).getByText('الخطوة الأولى')).toBeVisible();
  await expect(main(parent).getByText('أول دورة')).toBeVisible();
  await expect(main(parent).getByText('لم تحصل عليه بعد').first()).toBeVisible();

  // the admin sees the child's progress
  await admin.reload();
  await expect(main(admin).getByRole('region', { name: /الأطفال في هذه المجموعة/ })).toContainText(
    '100%',
  );

  // an adult session cannot open the child's file
  expect((await admin.request.get(href)).status()).toBe(401);

  await parentCtx.close();
  await adminCtx.close();
});
