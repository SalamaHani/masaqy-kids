import { expect, test, type Page } from '@playwright/test';
import {
  linkFromMail,
  login,
  PASSWORD,
  signedInParent,
  signInAdmin,
  uniqueEmail,
  useFreshIp,
} from './helpers';

useFreshIp();

const main = (page: Page) => page.getByRole('main');
const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
/** yesterday at 16:00, as the Saudi datetime-local value the admin form expects */
const yesterday = () =>
  `${new Date(Date.now() + 3 * 3_600_000 - 86_400_000).toISOString().slice(0, 10)}T16:00`;

test('a trainer is invited, teaches a group, takes attendance and reads the report', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const adminCtx = await browser.newContext();
  const trainerCtx = await browser.newContext();
  const parentCtx = await browser.newContext();
  const admin = await adminCtx.newPage();
  const coach = await trainerCtx.newPage();
  const parent = await parentCtx.newPage();

  // --- the admin invites a trainer from the Team page
  const coachEmail = uniqueEmail('coach');
  await signInAdmin(admin);
  await admin.getByRole('link', { name: 'الفريق' }).click();
  await expect(main(admin).getByRole('heading', { level: 1 })).toHaveText('الفريق');
  const invite = main(admin).getByRole('region', { name: 'ادعُ عضوًا جديدًا' });
  await invite.getByLabel('الاسم').fill('خالد المدرب');
  await invite.getByLabel('البريد الإلكتروني').fill(coachEmail);
  await invite.getByRole('button', { name: 'أرسل الدعوة' }).click();
  // identity sends the email before answering, so give it a little longer than the default
  await expect(invite.getByRole('status').or(invite.getByRole('alert'))).toContainText(coachEmail, {
    timeout: 15_000,
  });
  const member = main(admin).getByRole('listitem').filter({ hasText: coachEmail });
  await expect(member).toContainText('مدرب');
  await expect(member).toContainText('لم يفعّل حسابه بعد');

  // --- the trainer accepts the invitation and lands in the trainer space
  await coach.goto(await linkFromMail(coachEmail, 'دعوة للانضمام'));
  await coach.getByLabel('كلمة المرور الجديدة').fill(PASSWORD);
  await coach.getByLabel('أعد كتابة كلمة المرور').fill(PASSWORD);
  await coach.getByRole('button', { name: 'احفظ كلمة المرور' }).click();
  await expect(main(coach).getByRole('status')).toContainText('تم حفظ كلمة المرور');
  await login(coach, coachEmail);
  await expect(coach).toHaveURL(/\/ar\/trainer$/);
  await expect(main(coach).getByText('لم تُسند إليك أي مجموعة بعد')).toBeVisible();
  // the admin area stays closed to a trainer
  await coach.goto('/ar/admin');
  await expect(coach).toHaveURL(/\/ar\/account$/);

  // --- a parent with a child
  const parentEmail = await signedInParent(parent);
  await parent.getByRole('link', { name: 'أضف طفلًا' }).first().click();
  await parent.getByLabel('الاسم الأول أو اسم التدليل').fill('تميم');
  await parent.getByLabel('سنة الميلاد').selectOption(String(new Date().getFullYear() - 10));
  await parent.getByLabel('الروبوتات').check();
  await parent.getByRole('img', { name: 'باندا' }).click();
  await parent.getByRole('button', { name: 'أضف الطفل' }).click();
  await expect(parent).toHaveURL(/\/pin\?new=1$/);

  // --- the admin builds a course and a group taught by the new trainer
  const slug = `e2e-teach-${Date.now().toString(36)}`;
  await admin.goto('/ar/admin/courses/new');
  let form = main(admin).locator('form').first();
  await form
    .getByRole('combobox', { name: 'البرنامج' })
    .selectOption({ label: 'مدرسة الروبوتات الذكية' });
  await form.getByRole('textbox', { name: /العنوان في الرابط/ }).fill(slug);
  await form.getByRole('textbox', { name: 'بالعربية' }).nth(0).fill('روبوت المدرب');
  await form.getByRole('textbox', { name: 'بالعربية' }).nth(1).fill('نبني روبوتًا صغيرًا.');
  await form.getByRole('textbox', { name: /السعر بالريال/ }).fill('0');
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect(admin).toHaveURL(/\/ar\/admin\/courses\/[0-9a-f-]{36}\?created=1$/);
  await main(admin).getByRole('link', { name: 'مجموعات هذه الدورة' }).click();
  await main(admin).getByRole('link', { name: 'مجموعة جديدة' }).click();
  form = main(admin).locator('form').first();
  await form
    .getByRole('combobox', { name: 'المدرب' })
    .selectOption({ label: `خالد المدرب (${coachEmail})` });
  await form.getByLabel('أول يوم ممكن').fill(inDays(1));
  await form.getByRole('spinbutton', { name: 'عدد الجلسات' }).fill('3');
  await form.getByRole('checkbox', { name: 'الأحد' }).check();
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect(admin).toHaveURL(/\/ar\/admin\/cohorts\/[0-9a-f-]{36}\?created=1$/);
  const cohortUrl = admin.url().split('?')[0]!;

  const enroll = main(admin).getByRole('region', { name: /الأطفال في هذه المجموعة/ });
  await enroll.getByLabel('بريد ولي الأمر').fill(parentEmail);
  await enroll.getByRole('button', { name: 'ابحث' }).click();
  await main(admin).getByRole('button', { name: 'سجّل الطفل' }).click();
  await expect(main(admin).getByText('تم تسجيل الطفل.')).toBeVisible();

  // the first class already happened yesterday
  const first = main(admin)
    .locator('form')
    .filter({ has: admin.locator('input[name="sessionId"]') })
    .first();
  await first.locator('input[name="startsAt"]').fill(yesterday());
  await first.getByRole('button', { name: 'انقل' }).click();
  // the row re-renders with the saved time; a fresh load proves it was stored
  await expect(async () => {
    await admin.reload();
    await expect(main(admin).locator('input[name="startsAt"]').first()).toHaveValue(yesterday(), {
      timeout: 1_000,
    });
  }).toPass({ timeout: 15_000 });

  // --- the trainer sees the group and takes attendance
  await coach.goto('/ar/trainer');
  await main(coach)
    .getByRole('link', { name: /روبوت المدرب/ })
    .click();
  await expect(main(coach).getByRole('heading', { level: 1 })).toHaveText('روبوت المدرب');
  await expect(main(coach).getByRole('row', { name: /تميم/ })).toBeVisible();
  await main(coach).getByRole('link', { name: 'سجّل الحضور' }).first().click();
  await expect(main(coach).getByRole('heading', { level: 1 })).toContainText('الجلسة 1');
  await main(coach).getByRole('button', { name: 'الكل حاضر' }).click();
  await main(coach).getByText('متأخر', { exact: true }).click();
  await main(coach).getByPlaceholder('ملاحظة عن تميم (اختيارية)').fill('وصل بعد 10 دقائق');
  await main(coach).getByRole('button', { name: 'احفظ الحضور' }).click();
  await expect(main(coach).getByRole('status')).toContainText('تم حفظ الحضور.');

  // the report counts it: late still counts as attending
  await main(coach).getByRole('link', { name: 'المجموعة', exact: true }).click();
  const row = main(coach).getByRole('row', { name: /تميم/ });
  await expect(row).toContainText('100%');
  await expect(row).toContainText('متأخر 1');
  await expect(main(coach).getByRole('button', { name: 'اطبع التقرير' })).toBeVisible();

  // the trainer gives the group an assignment from here
  const assignments = main(coach).getByRole('region', { name: /الواجبات/ });
  await assignments.getByText('واجب جديد').click();
  await assignments.getByRole('textbox', { name: /عنوان الواجب · بالعربية/ }).fill('صمّم روبوتك');
  await assignments.getByRole('button', { name: 'أضف الواجب' }).click();
  await expect(coach).toHaveURL(/\/ar\/trainer\/assignments\/[0-9a-f-]{36}\?created=1$/);
  await main(coach).getByRole('link', { name: 'المجموعة', exact: true }).click();
  await expect(coach).toHaveURL(/\/ar\/trainer\/groups\/[0-9a-f-]{36}/);

  // --- with attendance taken, the admin can no longer rebuild the whole schedule
  await admin.goto(cohortUrl);
  const rebuild = main(admin).locator('details').filter({ hasText: 'أعد إنشاء الجدول' });
  await rebuild.locator('summary').click();
  await rebuild.getByLabel('أول يوم ممكن').fill(inDays(8));
  await rebuild.getByRole('checkbox', { name: 'الاثنين' }).check();
  await rebuild.getByRole('button', { name: 'أعد إنشاء الجدول' }).click();
  await expect(rebuild.getByRole('alert').or(rebuild.getByRole('status'))).toContainText(
    'سُجّل الحضور في هذه المجموعة',
  );
  // and the admin can open the same report
  await main(admin).getByRole('link', { name: 'الحضور وتقرير المجموعة' }).click();
  await expect(main(admin).getByRole('row', { name: /تميم/ })).toContainText('100%');

  await adminCtx.close();
  await trainerCtx.close();
  await parentCtx.close();
});
