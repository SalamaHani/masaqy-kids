import { expect, test, type Page } from '@playwright/test';
import { signInAdmin, useFreshIp } from './helpers';

useFreshIp();

const main = (page: Page) => page.getByRole('main');
const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

async function createCourse(page: Page, slug: string) {
  await page.goto('/ar/admin/courses/new');
  const form = main(page).locator('form').first();
  await form
    .getByRole('combobox', { name: 'البرنامج' })
    .selectOption({ label: 'مدرسة المنازل الذكية' });
  await form.getByRole('textbox', { name: /العنوان في الرابط/ }).fill(slug);
  await form.getByRole('textbox', { name: 'بالعربية' }).nth(0).fill('بيتي الذكي');
  await form
    .getByRole('textbox', { name: 'بالعربية' })
    .nth(1)
    .fill('يبني الطفل نموذج منزل بإضاءة ذكية.');
  await form.getByRole('textbox', { name: /السعر بالريال/ }).fill('300');
  await form.getByRole('checkbox', { name: 'منشور للزوار' }).check();
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect(page).toHaveURL(/\/ar\/admin\/courses\/[0-9a-f-]{36}\?created=1$/);
}

test('an admin schedules a group, visitors see dates and seats, registration closes', async ({
  page,
}) => {
  const slug = `e2e-group-${Date.now().toString(36)}`;
  await signInAdmin(page);
  await createCourse(page, slug);

  // from the course, open its groups and add one
  await main(page).getByRole('link', { name: 'مجموعات هذه الدورة' }).click();
  await main(page).getByRole('link', { name: 'مجموعة جديدة' }).click();
  const form = main(page).locator('form').first();
  await expect(form.getByRole('combobox', { name: 'الدورة' })).toHaveValue(/[0-9a-f-]{36}/);
  await form.getByRole('textbox', { name: /المكان .* بالعربية/ }).fill('مقر الأكاديمية، الرياض');
  await form.getByRole('spinbutton', { name: 'عدد المقاعد' }).fill('10');
  await form.getByLabel('أول يوم ممكن').fill(inDays(30));
  await form.getByLabel('وقت البدء').fill('16:30');
  await form.getByRole('spinbutton', { name: 'عدد الجلسات' }).fill('6');
  await form.getByRole('checkbox', { name: 'الأحد' }).check();
  await form.getByRole('checkbox', { name: 'الثلاثاء' }).check();
  await form.getByRole('checkbox', { name: 'منشورة للزوار' }).check();
  await form.getByRole('button', { name: 'حفظ' }).click();

  await expect(page).toHaveURL(/\/ar\/admin\/cohorts\/[0-9a-f-]{36}\?created=1$/);
  await expect(main(page).getByText('تم إنشاء المجموعة وجدولها')).toBeVisible();
  await expect(main(page).getByRole('heading', { name: /الجلسات \(6\)/ })).toBeVisible();
  const adminUrl = page.url().split('?')[0]!;

  // the visitor sees the group with its days, time and seats
  await page.goto(`/ar/courses/${slug}`);
  const group = main(page)
    .getByRole('region', { name: 'المجموعات القادمة' })
    .getByRole('listitem')
    .first();
  await expect(group).toContainText('الأحد');
  await expect(group).toContainText('الثلاثاء');
  await expect(group).toContainText('مقر الأكاديمية، الرياض');
  await expect(group).toContainText('المقاعد المتبقية: 10 من 10');
  await expect(group).toContainText('التسجيل متاح');
  await page.goto('/ar/courses?availability=open');
  await expect(main(page).getByRole('heading', { name: 'بيتي الذكي' })).toBeVisible();

  // the admin closes registration; the public page follows
  await page.goto(adminUrl);
  await main(page).getByRole('button', { name: 'أغلق التسجيل' }).click();
  await expect(main(page).getByRole('button', { name: 'افتح التسجيل الآن' })).toBeVisible();
  await page.goto(`/ar/courses/${slug}`);
  await expect(main(page).getByRole('region', { name: 'المجموعات القادمة' })).toContainText(
    'التسجيل مغلق',
  );

  // clean up: a course with groups cannot be deleted, so the group goes first
  await page.goto(adminUrl);
  const del = main(page).locator('details', { hasText: 'حذف المجموعة' });
  await del.locator('summary').click();
  await del.getByRole('button', { name: 'تأكيد الحذف' }).click();
  await expect(page).toHaveURL(/\/ar\/admin\/cohorts$/);
  await page.goto('/ar/admin/courses');
  await main(page)
    .getByRole('link', { name: /بيتي الذكي/ })
    .click();
  const delCourse = main(page).locator('details', { hasText: 'حذف الدورة' });
  await delCourse.locator('summary').click();
  await delCourse.getByRole('button', { name: 'تأكيد الحذف' }).click();
  await expect(page).toHaveURL(/\/ar\/admin\/courses$/);
});
