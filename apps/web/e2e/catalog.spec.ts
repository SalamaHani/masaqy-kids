import { expect, test, type Page } from '@playwright/test';
import { signInAdmin, useFreshIp } from './helpers';

useFreshIp();

const main = (page: Page) => page.getByRole('main');

test('a visitor browses, filters and opens a program', async ({ page }) => {
  await page.goto('/ar');
  // featured programs sit on the home page and link to the full list
  await expect(page.getByRole('heading', { name: 'برامج مميزة' })).toBeVisible();
  await page.getByRole('link', { name: 'كل البرامج' }).click();
  await expect(page).toHaveURL(/\/ar\/programs$/);
  await expect(main(page).getByRole('heading', { level: 1 })).toHaveAccessibleName(
    'البرامج التعليمية',
  );
  await expect(main(page).getByText('17 نتيجة')).toBeVisible();

  // filters are a plain GET form: the result has its own address
  await main(page).getByRole('combobox', { name: 'المجال' }).selectOption('ROBOTICS');
  await main(page).getByRole('button', { name: 'اعرض النتائج' }).click();
  await expect(page).toHaveURL(/field=ROBOTICS/);
  await expect(main(page).getByText('3 نتيجة')).toBeVisible();

  await main(page)
    .getByRole('link', { name: /عرض التفاصيل.*مدرسة الروبوتات الذكية/ })
    .click();
  await expect(page).toHaveURL(/\/ar\/programs\/smart-robotics-school$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(
    'مدرسة الروبوتات الذكية',
  );
  await expect(page.getByRole('heading', { name: 'رحلة التعلم حسب العمر' })).toBeVisible();
  await expect(page.getByText('روبوت يتجنب العوائق')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'دورات هذا البرنامج' })).toBeVisible();

  // a program with no courses yet: an honest message and a way to ask (no test adds courses here)
  await page.goto('/ar/programs/xr-lab');
  await expect(page.getByText('تُعلن دورات هذا البرنامج ومواعيدها قريبًا')).toBeVisible();
  await expect(page.getByRole('link', { name: 'أرسل استفسارًا' })).toHaveAttribute(
    'href',
    '/ar/contact#form',
  );

  // search with no match shows the empty state
  await page.goto('/ar/programs?q=zzzz-nothing');
  await expect(main(page).getByText('لا توجد برامج تطابق اختيارك')).toBeVisible();
});

test('english program page and unknown program', async ({ page }) => {
  await page.goto('/en/programs/ai-school');
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName('AI School');
  await expect(page.getByText('Ages 6–16').first()).toBeVisible();
  const res = await page.goto('/en/programs/no-such-program');
  expect(res?.status()).toBe(404);
});

test('an admin adds a priced course and visitors see it', async ({ page }) => {
  const slug = `e2e-course-${Date.now().toString(36)}`;
  await signInAdmin(page);
  await page.getByRole('link', { name: 'الدورات' }).click();
  await page.getByRole('link', { name: 'دورة جديدة' }).click();

  const form = main(page).locator('form').first();
  await form
    .getByRole('combobox', { name: 'البرنامج' })
    .selectOption({ label: 'مدرسة الروبوتات الذكية' });
  await form.getByRole('textbox', { name: /العنوان في الرابط/ }).fill(slug);
  await form.getByRole('textbox', { name: 'بالعربية' }).nth(0).fill('روبوتي الأول');
  await form.getByRole('textbox', { name: 'بالإنجليزية' }).nth(0).fill('My first robot');
  await form
    .getByRole('textbox', { name: 'بالعربية' })
    .nth(1)
    .fill('يبني الطفل روبوتًا يتحرك ويتجنب العوائق.');
  await form
    .getByRole('textbox', { name: 'بالإنجليزية' })
    .nth(1)
    .fill('Children build a robot that moves and avoids obstacles.');
  await form.getByRole('textbox', { name: /السعر بالريال/ }).fill('450.50');
  await form.getByRole('checkbox', { name: 'منشور للزوار' }).check();
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect(page).toHaveURL(/\/ar\/admin\/courses\/[0-9a-f-]{36}\?created=1$/);
  await expect(main(page).getByRole('status').first()).toContainText('تم الإنشاء');

  // public: listed under the program and on its own page, with the exact price
  await page.goto(`/ar/courses/${slug}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName('روبوتي الأول');
  await expect(page.getByRole('complementary')).toContainText('450.50');
  await expect(page.getByText('مواعيد المجموعات وعدد المقاعد تُعلن قريبًا')).toBeVisible();
  await page.goto('/ar/programs/smart-robotics-school');
  await expect(page.getByRole('link', { name: /روبوتي الأول/ })).toBeVisible();

  // the program cannot be deleted while it has courses; the course can
  await page.goto('/ar/admin/programs');
  await main(page)
    .getByRole('link', { name: /مدرسة الروبوتات الذكية/ })
    .click();
  const delProgram = main(page).locator('details', { hasText: 'حذف البرنامج' });
  await delProgram.locator('summary').click();
  await delProgram.getByRole('button', { name: /تأكيد الحذف|احذف/ }).click();
  await expect(delProgram.getByRole('status').or(delProgram.getByRole('alert'))).toContainText(
    'لا يمكن حذف برنامج له دورات',
  );

  await page.goto('/ar/admin/courses');
  await main(page)
    .getByRole('link', { name: /روبوتي الأول/ })
    .click();
  const delCourse = main(page).locator('details', { hasText: 'حذف الدورة' });
  await delCourse.locator('summary').click();
  await delCourse.getByRole('button', { name: /تأكيد الحذف|احذف/ }).click();
  await expect(page).toHaveURL(/\/ar\/admin\/courses$/);
  const gone = await page.goto(`/ar/courses/${slug}`);
  expect(gone?.status()).toBe(404);
});
