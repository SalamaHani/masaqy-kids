import { expect, test, type Page } from '@playwright/test';
import { signedInParent, signInAdmin, useFreshIp } from './helpers';

useFreshIp();

const main = (page: Page) => page.getByRole('main');
const PIN = ['قطة', 'صاروخ', 'شمس', 'قطة'];
const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
/** A real 3x2 PNG. */
const tinyPng = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000030000000208020000001216f14d0000001549444154789c63f8cfc0f09f81e13f03c3ff0c0c0c00a4a50dfb7b6f61d40000000049454e44ae426082',
  'hex',
);

test('a quiz and an assignment, from the admin to the child and back', async ({ browser }) => {
  test.setTimeout(240_000);
  const parentCtx = await browser.newContext();
  const adminCtx = await browser.newContext();
  const kid = await parentCtx.newPage();
  const admin = await adminCtx.newPage();

  // --- a parent adds a child with a picture PIN
  const parentEmail = await signedInParent(kid);
  await kid.getByRole('link', { name: 'أضف طفلًا' }).first().click();
  await kid.getByLabel('الاسم الأول أو اسم التدليل').fill('هيا');
  await kid.getByLabel('سنة الميلاد').selectOption(String(new Date().getFullYear() - 9));
  await kid.getByLabel('الروبوتات').check();
  await kid.getByRole('img', { name: 'باندا' }).click();
  await kid.getByRole('button', { name: 'أضف الطفل' }).click();
  await expect(kid).toHaveURL(/\/pin\?new=1$/);
  const username = (await kid.locator('span[dir="ltr"]').first().textContent())!.trim();
  for (const n of PIN) await kid.getByRole('button', { name: n, exact: true }).click();
  await kid.getByRole('button', { name: 'احفظ كلمة الصور' }).click();
  await expect(main(kid).getByRole('status')).toContainText('تم حفظ كلمة الصور', {
    timeout: 15_000,
  });

  // --- the admin builds a course with a quiz lesson
  const slug = `e2e-quiz-${Date.now().toString(36)}`;
  await signInAdmin(admin);
  await admin.goto('/ar/admin/courses/new');
  let form = main(admin).locator('form').first();
  await form
    .getByRole('combobox', { name: 'البرنامج' })
    .selectOption({ label: 'مدرسة الفضاء والذكاء الاصطناعي' });
  await form.getByRole('textbox', { name: /العنوان في الرابط/ }).fill(slug);
  await form.getByRole('textbox', { name: 'بالعربية' }).nth(0).fill('رحلة إلى الكواكب');
  await form.getByRole('textbox', { name: 'بالعربية' }).nth(1).fill('نتعرّف على المجموعة الشمسية.');
  await form.getByRole('textbox', { name: /السعر بالريال/ }).fill('0');
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect(admin).toHaveURL(/\/ar\/admin\/courses\/[0-9a-f-]{36}\?created=1$/);
  const courseUrl = admin.url().split('?')[0]!;

  await main(admin).getByRole('link', { name: 'الدروس والوحدات' }).click();
  await main(admin).getByLabel('عنوان الوحدة · بالعربية').last().fill('الكواكب');
  await main(admin).getByRole('button', { name: 'أضف الوحدة' }).click();
  await main(admin).getByRole('link', { name: 'درس جديد' }).click();
  form = main(admin).locator('form').first();
  await form.getByRole('combobox', { name: 'نوع الدرس' }).selectOption('QUIZ');
  await form.getByRole('textbox', { name: 'بالعربية' }).nth(0).fill('اختبار الكواكب');
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect(admin).toHaveURL(/\/ar\/admin\/lessons\/[0-9a-f-]{36}\?created=1$/);

  // two questions: single choice and short answer
  const quiz = main(admin).getByRole('region', { name: 'أسئلة الاختبار' });
  await quiz.getByRole('button', { name: 'أضف سؤالًا' }).click();
  let q = quiz.getByRole('listitem').nth(0);
  await q.getByRole('textbox', { name: 'بالعربية' }).nth(0).fill('ما أكبر كوكب؟');
  await q.getByRole('textbox', { name: 'بالعربية' }).nth(1).fill('المريخ');
  await q.getByRole('textbox', { name: 'بالعربية' }).nth(2).fill('المشتري');
  await q.getByRole('checkbox', { name: 'صحيح' }).nth(1).check();
  await quiz.getByRole('button', { name: 'أضف سؤالًا' }).click();
  q = quiz.getByRole('listitem').nth(1);
  await q.getByRole('combobox', { name: 'نوع السؤال' }).selectOption('SHORT');
  await q.getByRole('textbox', { name: 'بالعربية' }).nth(0).fill('ما اسم نجمنا؟');
  await q.getByLabel('الإجابات المقبولة (سطر لكل إجابة)').fill('الشمس');
  await quiz.getByRole('button', { name: 'احفظ الأسئلة' }).click();
  await expect(quiz.getByRole('status')).toContainText('تم الحفظ');

  // now the lesson can be published
  form = main(admin).locator('form').first();
  await form.getByRole('checkbox', { name: 'منشور للأطفال المسجلين' }).check();
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect(form.getByRole('status')).toContainText('تم الحفظ');

  // --- a group, the child enrolled, and an assignment
  await admin.goto(courseUrl);
  await main(admin).getByRole('link', { name: 'مجموعات هذه الدورة' }).click();
  await main(admin).getByRole('link', { name: 'مجموعة جديدة' }).click();
  form = main(admin).locator('form').first();
  await form.getByLabel('أول يوم ممكن').fill(inDays(1));
  await form.getByRole('spinbutton', { name: 'عدد الجلسات' }).fill('2');
  await form.getByRole('checkbox', { name: 'الأحد' }).check();
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect(admin).toHaveURL(/\/ar\/admin\/cohorts\/[0-9a-f-]{36}\?created=1$/);

  const enroll = main(admin).getByRole('region', { name: /الأطفال في هذه المجموعة/ });
  await enroll.getByLabel('بريد ولي الأمر').fill(parentEmail);
  await enroll.getByRole('button', { name: 'ابحث' }).click();
  await main(admin).getByRole('button', { name: 'سجّل الطفل' }).click();
  await expect(main(admin).getByText('تم تسجيل الطفل.')).toBeVisible();

  const assignments = main(admin).getByRole('region', { name: /الواجبات/ });
  await assignments.getByText('واجب جديد').click();
  await assignments
    .getByRole('textbox', { name: /عنوان الواجب · بالعربية/ })
    .fill('ارسم المجموعة الشمسية');
  await assignments
    .getByRole('textbox', { name: /التعليمات · بالعربية/ })
    .fill('ارسم الكواكب بالترتيب وصوّر رسمتك.');
  await assignments.getByRole('button', { name: 'أضف الواجب' }).click();
  await expect(admin).toHaveURL(/\/ar\/admin\/assignments\/[0-9a-f-]{36}\?created=1$/);
  const assignmentUrl = admin.url().split('?')[0]!;

  // --- the child takes the quiz
  await kid.getByRole('button', { name: 'تسجيل الخروج' }).click();
  await kid.goto('/ar/kids/login');
  await kid.getByLabel('اسم الدخول').fill(username);
  for (const n of PIN) await kid.getByRole('button', { name: n, exact: true }).click();
  await kid.getByRole('button', { name: 'ادخل' }).click();
  await expect(kid).toHaveURL(/\/ar\/kids$/);
  await main(kid).getByRole('link', { name: 'ابدأ أول درس' }).click();
  await expect(main(kid).getByRole('heading', { level: 1 })).toHaveText('اختبار الكواكب');
  // no "I finished" button on a quiz: passing finishes it
  await expect(main(kid).getByRole('button', { name: 'أنهيت الدرس' })).toHaveCount(0);

  await main(kid).getByLabel('المريخ').check();
  await main(kid).getByRole('textbox', { name: 'اكتب إجابتك' }).fill('القمر');
  await main(kid).getByRole('button', { name: 'أرسل إجاباتي' }).click();
  await expect(main(kid).getByText('نتيجتك 0%')).toBeVisible();
  await expect(main(kid).getByText('الإجابة الصحيحة: المشتري')).toBeVisible();
  await main(kid).getByRole('button', { name: 'حاول مرة أخرى' }).click();
  await main(kid).getByLabel('المشتري').check();
  await main(kid).getByRole('textbox', { name: 'اكتب إجابتك' }).fill('الشَّمس');
  await main(kid).getByRole('button', { name: 'أرسل إجاباتي' }).click();
  await expect(main(kid).getByText('أحسنت! نجحت بنتيجة 100%')).toBeVisible();

  // --- the child hands in the assignment with a photo
  await kid.goto('/ar/kids');
  await main(kid)
    .getByRole('link', { name: /ارسم المجموعة الشمسية/ })
    .click();
  await main(kid).getByRole('textbox', { name: 'اكتب عن عملك' }).fill('رسمت الكواكب الثمانية.');
  await main(kid)
    .locator('input[type="file"]')
    .setInputFiles({ name: 'رسمتي.png', mimeType: 'image/png', buffer: tinyPng });
  await expect(main(kid).getByText('رسمتي.png')).toBeVisible();
  await main(kid).getByRole('button', { name: 'سلّم الواجب' }).click();
  await expect(main(kid).getByText('تم تسليم الواجب.')).toBeVisible();

  // --- the admin reviews; the child reads the feedback
  await admin.goto(assignmentUrl);
  const sub = main(admin)
    .getByRole('region', { name: /التسليمات/ })
    .getByRole('listitem')
    .first();
  await expect(sub).toContainText('هيا');
  await expect(sub).toContainText('رسمت الكواكب الثمانية.');
  await sub.getByRole('spinbutton', { name: /الدرجة/ }).fill('9');
  await sub.getByRole('textbox', { name: 'ملاحظاتك للطفل' }).fill('رسمة رائعة ومرتبة!');
  await sub.getByRole('button', { name: 'احفظ التقييم' }).click();
  await expect(sub.getByRole('status')).toContainText('تم التقييم');

  await kid.reload();
  await expect(main(kid).getByText('درجتك: 9 من 10')).toBeVisible();
  await expect(main(kid).getByText('رسمة رائعة ومرتبة!')).toBeVisible();
  await expect(main(kid).getByRole('button', { name: /سلّم الواجب|حدّث ما سلّمته/ })).toHaveCount(0);

  await parentCtx.close();
  await adminCtx.close();
});
