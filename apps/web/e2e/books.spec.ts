import { expect, test, type Page } from '@playwright/test';
import { signedInParent, useFreshIp } from './helpers';

useFreshIp();

/**
 * The coloring book maker, through the real stack with the local drawing stub
 * (tools/image-ai-stub) standing in for OpenAI: the activities service must run with
 * OPENAI_API_KEY set and OPENAI_BASE_URL=http://localhost:4098/v1.
 */

const main = (page: Page) => page.getByRole('main');
const PIN = ['قطة', 'صاروخ', 'شمس', 'قطة'];
/** A well-formed 4x3 PNG: the "photo" of the child. */
const photo = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000040000000308020000003b9639910000001049444154789c63a8d36a8323069c1c0013e20e29d1006cef0000000049454e44ae426082',
  'hex',
);
const shots = process.env.BOOKS_SHOTS_DIR;
const shot = async (page: Page, name: string) => {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
};

test('a child makes a 7-page coloring book with their face, redraws, colours and downloads it', async ({
  page,
}) => {
  test.setTimeout(300_000);

  // --- the parent adds a child, a picture PIN, and the child's photo
  await signedInParent(page);
  await page.getByRole('link', { name: 'أضف طفلًا' }).first().click();
  await page.getByLabel('الاسم الأول أو اسم التدليل').fill('ريم');
  await page.getByLabel('سنة الميلاد').selectOption(String(new Date().getFullYear() - 8));
  await page.getByRole('img', { name: 'باندا' }).click();
  await page.getByRole('button', { name: 'أضف الطفل' }).click();
  await expect(page).toHaveURL(/\/pin\?new=1$/, { timeout: 20_000 });
  const childBase = page.url().replace(/\/pin\?new=1$/, '');
  const username = (await page.locator('span[dir="ltr"]').first().textContent())!.trim();
  for (const n of PIN) await page.getByRole('button', { name: n, exact: true }).click();
  await page.getByRole('button', { name: 'احفظ كلمة الصور' }).click();
  await expect(main(page).getByRole('status')).toContainText('تم حفظ كلمة الصور', {
    timeout: 15_000,
  });

  await page.goto(`${childBase}/activities`);
  const face = main(page).getByRole('region', { name: 'صورة طفلك لكتب التلوين' });
  await expect(face.getByText('OpenAI')).toBeVisible();
  await face.getByLabel(/اختر صورة/).setInputFiles({
    name: 'reem.png',
    mimeType: 'image/png',
    buffer: photo,
  });
  await face.getByRole('button', { name: 'احفظ الصورة' }).click();
  await expect(face.getByRole('status')).toContainText('حُفظت الصورة.');
  const preview = face.getByRole('img', { name: 'صورة ريم' });
  await expect(preview).toBeVisible();
  // the photo really loads (a broken image would have no natural size)
  await expect
    .poll(() => preview.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
    .toBe(4);
  await shot(page, '1-parent-photo');

  // --- the child signs in and opens the book maker from the Smart Center
  await page.getByRole('button', { name: 'تسجيل الخروج' }).click();
  await page.goto('/ar/kids/login');
  await page.getByLabel('اسم الدخول').fill(username);
  for (const n of PIN) await page.getByRole('button', { name: n, exact: true }).click();
  await page.getByRole('button', { name: 'ادخل' }).click();
  await expect(page).toHaveURL(/\/ar\/kids$/, { timeout: 20_000 });
  await page.goto('/ar/kids/center/books');
  await expect(
    main(page).getByRole('heading', { name: 'صانع كتاب التلوين', level: 1 }),
  ).toBeVisible();

  // --- ideas to help: one tap fills the title and the idea
  await main(page).getByRole('button', { name: 'رحلة إلى الفضاء' }).click();
  await expect(main(page).getByLabel('عنوان الكتاب')).toHaveValue('رحلة إلى الفضاء');
  await expect(main(page).getByLabel('ما فكرة كتابك؟')).toHaveValue(/القمر/);
  await main(page).getByLabel('عنوان الكتاب').fill('ريم في الفضاء');
  await main(page).getByText('مانغا').click();
  await expect(main(page).getByRole('checkbox', { name: /ضع صورتي في القصة/ })).toBeChecked();
  // rewrite one page before drawing
  await main(page).getByText('عدّل وصف الصفحات قبل الرسم').click();
  await main(page).getByLabel('الصفحة 4').fill('ريم تلتقي بروبوت لطيف على القمر');
  await shot(page, '2-book-form');
  await main(page).getByRole('button', { name: 'ارسم كتابي' }).click();

  // --- the book page: seven pages drawn one by one
  await expect(page).toHaveURL(/\/ar\/kids\/center\/books\/[0-9a-f-]{36}$/, { timeout: 20_000 });
  await expect(main(page).getByRole('heading', { name: 'ريم في الفضاء' })).toBeVisible();
  await expect(main(page).getByText('ريم تلتقي بروبوت لطيف على القمر')).toBeVisible();
  await expect(main(page).getByText('جاهز', { exact: true })).toBeVisible({ timeout: 120_000 });
  await expect(main(page).getByRole('link', { name: 'لوّن الصفحة' })).toHaveCount(7);
  await shot(page, '3-book-ready');

  // --- rewrite page 3 and redraw it
  const page3 = main(page).getByRole('listitem').filter({ hasText: 'الصفحة 3' });
  await page3.getByRole('button', { name: 'عدّل الوصف' }).click();
  await page3.getByRole('textbox').fill('ريم ترى ديناصورًا يطير بين النجوم');
  await page3.getByRole('button', { name: 'أعد الرسم' }).click();
  await expect(main(page).getByText('ريم ترى ديناصورًا يطير بين النجوم')).toBeVisible();
  await expect(main(page).getByText('جاهز', { exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(main(page).getByText(/يمكنك إعادة رسم 14 صفحات أخرى اليوم/)).toBeVisible();

  // --- colour page 2 with the fill and save it
  await main(page)
    .getByRole('listitem')
    .filter({ hasText: 'الصفحة 2' })
    .getByRole('link', { name: 'لوّن الصفحة' })
    .click();
  await expect(page).toHaveURL(/\/color\/2$/);
  const canvas = main(page).getByRole('img', { name: 'لوّن الصفحة 2' });
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(1000); // the line art loads into the canvas
  const box = (await canvas.boundingBox())!;
  await page.getByRole('radio', { name: 'أزرق' }).click();
  await canvas.click({ position: { x: box.width * 0.5, y: box.height * 0.15 } }); // the sky
  await page.getByRole('radio', { name: 'أخضر', exact: true }).click();
  await canvas.click({ position: { x: box.width * 0.5, y: box.height * 0.9 } }); // the ground
  await shot(page, '4-colouring');
  await main(page).getByRole('button', { name: 'احفظ التلوين' }).click();
  await expect(main(page).getByRole('status')).toContainText('حُفظ التلوين!');
  await main(page).getByRole('link', { name: 'رجوع إلى الكتاب' }).click();
  await expect(
    main(page).getByRole('listitem').filter({ hasText: 'الصفحة 2' }).getByText('ملوّنة'),
  ).toBeVisible();

  // --- the printable PDF and the coloured PDF. Fetched with the child's session rather than
  // clicked: headless Chrome's built-in PDF viewer cancels PDF downloads (desktop Chrome does not).
  for (const name of ['نزّل الكتاب للطباعة (PDF)', 'نزّل كتابي الملوّن (PDF)']) {
    const link = main(page).getByRole('link', { name });
    await expect(link).toHaveAttribute('download', '');
    const res = await page.request.get((await link.getAttribute('href'))!);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toBe('application/pdf');
    expect(res.headers()['content-disposition']).toMatch(/^attachment; filename="[^"]+\.pdf"/);
    const pdf = await res.body();
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    if (shots) {
      const { writeFileSync } = await import('node:fs');
      writeFileSync(`${shots}/${name.includes('الملوّن') ? 'colored' : 'print'}.pdf`, pdf);
    }
  }
  await shot(page, '5-book-final');

  // --- the book is on the shelf, and can be deleted
  await page.goto('/ar/kids/center/books');
  await expect(main(page).getByRole('link', { name: /ريم في الفضاء/ })).toBeVisible();
  await expect(main(page).getByText('يمكنك صنع 2 كتب أخرى اليوم.')).toBeVisible();
  await main(page)
    .getByRole('link', { name: /ريم في الفضاء/ })
    .click();
  await main(page).getByRole('button', { name: 'احذف الكتاب' }).click();
  await main(page).getByRole('button', { name: 'نعم، احذف' }).click();
  await expect(page).toHaveURL(/\/ar\/kids\/center\/books$/, { timeout: 20_000 });
  await expect(main(page).getByText('لا توجد كتب بعد. اكتب فكرتك وابدأ!')).toBeVisible();
});
