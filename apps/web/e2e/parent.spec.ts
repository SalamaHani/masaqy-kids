import { expect, test, type Page } from '@playwright/test';
import { signedInParent, useFreshIp } from './helpers';

useFreshIp();

const PIN = ['قطة', 'صاروخ', 'شمس', 'قطة'];

async function addChild(page: Page, name: string) {
  await page.getByRole('link', { name: 'أضف طفلًا' }).first().click();
  await page.getByLabel('الاسم الأول أو اسم التدليل').fill(name);
  await page.getByLabel('سنة الميلاد').selectOption(String(new Date().getFullYear() - 8));
  await page.getByLabel('الروبوتات').check();
  await page.getByLabel('البرمجة').check();
  await page.getByRole('img', { name: 'باندا' }).click();
  await page.getByRole('button', { name: 'أضف الطفل' }).click();
  await expect(page).toHaveURL(/\/ar\/parent\/children\/[0-9a-f-]{36}\/pin\?new=1$/);
}

async function tapPictures(page: Page, names: string[]) {
  for (const n of names) await page.getByRole('button', { name: n, exact: true }).click();
}

test('a parent adds a child, sets a picture PIN and consents, then the child signs in', async ({
  page,
  context,
}) => {
  await signedInParent(page);
  await expect(page).toHaveURL(/\/ar\/parent$/);
  await expect(page.getByText('لم تضف أي طفل بعد')).toBeVisible();

  await addChild(page, 'ليان');
  // after adding, the parent goes straight to the picture PIN
  await expect(page).toHaveURL(/\/ar\/parent\/children\/[0-9a-f-]+\/pin\?new=1$/);
  const username = (await page.locator('span[dir="ltr"]').first().textContent())!.trim();
  expect(username).toMatch(/^[a-z]+-[a-z]+-\d{2,4}$/);

  await tapPictures(page, PIN);
  await page.getByRole('button', { name: 'احفظ كلمة الصور' }).click();
  await expect(page.getByRole('main').getByRole('status')).toContainText('تم حفظ كلمة الصور');

  // consents: everything starts off; turn one on and see it in the history
  await page.getByRole('link', { name: 'الخصوصية والموافقات' }).click();
  for (const c of await page.getByRole('checkbox').all()) await expect(c).not.toBeChecked();
  await expect(page.getByText('كل الموافقات مغلقة')).toBeVisible();
  await page.getByRole('checkbox', { name: /نشر أعمال الطفل/ }).check();
  await page.getByRole('button', { name: 'احفظ اختياراتي' }).click();
  await expect(page.getByRole('main').getByRole('status')).toContainText('تم حفظ اختياراتك');
  await page.reload();
  await expect(page.getByRole('checkbox', { name: /نشر أعمال الطفل/ })).toBeChecked();
  await expect(page.getByRole('listitem').filter({ hasText: 'موافقة' })).toHaveCount(1);

  // sign out as parent; the child signs in on the kids page with name + pictures
  await page.getByRole('button', { name: 'تسجيل الخروج' }).click();
  await expect(page).toHaveURL(/\/ar\/login$/);
  await page.goto('/ar/kids/login');
  await page.getByLabel('اسم الدخول').fill(username);
  await tapPictures(page, ['قطة', 'كلب', 'شمس', 'قطة']); // wrong
  await page.getByRole('button', { name: 'ادخل' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText(
    'الاسم أو الصور غير صحيحة. جرّب مرة أخرى.',
  );

  await tapPictures(page, PIN);
  await page.getByRole('button', { name: 'ادخل' }).click();
  await expect(page).toHaveURL(/\/ar\/kids$/);
  await expect(page.getByRole('heading', { name: 'أهلًا يا ليان!' })).toBeVisible();
  await expect(page.locator('[data-surface="kids"]')).toBeVisible();

  // the kids space has no way out: every link stays inside it
  const hrefs = await page
    .getByRole('link')
    .evaluateAll((els) => els.map((e) => e.getAttribute('href')));
  expect(hrefs.length).toBeGreaterThan(0);
  for (const h of hrefs) expect(h).toMatch(/^\/ar\/kids(\/|$)/);
  // and the child cannot reach the parent area
  await page.goto('/ar/parent');
  await expect(page).toHaveURL(/\/ar\/login\?next=/);
  expect((await context.cookies()).some((c) => c.name === 'mk_at')).toBe(false);

  await page.goto('/ar/kids');
  await page.getByRole('button', { name: 'خروج' }).click();
  await expect(page).toHaveURL(/\/ar\/kids\/login$/);
});

test('"Open kids space" signs the parent out on this device and opens the child space', async ({
  page,
  context,
}) => {
  await signedInParent(page);
  await addChild(page, 'يوسف');
  await page.getByRole('link', { name: 'الرئيسية' }).click();
  await expect(page.getByText('يدخل من جهازك فقط')).toBeVisible();

  await page.getByRole('button', { name: 'افتح مساحة الطفل' }).click();
  await expect(page).toHaveURL(/\/ar\/kids$/);
  await expect(page.getByRole('heading', { name: 'أهلًا يا يوسف!' })).toBeVisible();

  const names = (await context.cookies()).map((c) => c.name);
  expect(names).toContain('mk_kat');
  expect(names).not.toContain('mk_at');
  expect(names).not.toContain('mk_rt');

  await page.goto('/ar/parent/children');
  await expect(page).toHaveURL(/\/ar\/login\?next=/);
});

test('a parent edits and then deletes a child profile', async ({ page }) => {
  await signedInParent(page);
  await addChild(page, 'نور');
  await page.getByRole('link', { name: 'البيانات' }).click();
  await page.getByLabel('الاسم الأول أو اسم التدليل').fill('نورة');
  await page.getByRole('button', { name: 'احفظ التغييرات' }).click();
  await expect(page.getByRole('main').getByRole('status')).toContainText('تم حفظ التغييرات');

  // a name with digits is refused next to the field
  await page.getByLabel('الاسم الأول أو اسم التدليل').fill('Noura 2017');
  await page.getByRole('button', { name: 'احفظ التغييرات' }).click();
  await expect(page.getByText('اكتب اسمًا بالحروف فقط')).toBeVisible();

  await page.getByRole('link', { name: 'حذف الملف' }).click();
  await expect(page.getByText('لا يمكن التراجع عن الحذف')).toBeVisible();
  await page.getByRole('button', { name: 'احذف الملف نهائيًا' }).click();
  await expect(page).toHaveURL(/\/ar\/parent$/);
  await expect(page.getByText('لم تضف أي طفل بعد')).toBeVisible();
});

test('another parent’s child page is not found', async ({ page, browser }) => {
  await signedInParent(page);
  await addChild(page, 'ريم');
  const childUrl = page.url().replace(/\/pin\?new=1$/, '');

  const other = await browser.newPage();
  const octet = () => Math.floor(Math.random() * 250) + 1;
  await other.setExtraHTTPHeaders({ 'x-forwarded-for': `198.19.${octet()}.${octet()}` });
  await signedInParent(other, 'والد آخر');
  for (const path of ['', '/pin', '/privacy', '/delete']) {
    const res = await other.goto(childUrl + path);
    expect(res?.status()).toBe(404);
    await expect(other.getByText('ريم')).toHaveCount(0);
  }
  await other.close();
});

test('a child signing in on a device where a parent is signed in ends the parent session', async ({
  page,
  context,
}) => {
  await signedInParent(page);
  await addChild(page, 'سلمان');
  const username = (await page.locator('span[dir="ltr"]').first().textContent())!.trim();
  await tapPictures(page, PIN);
  await page.getByRole('button', { name: 'احفظ كلمة الصور' }).click();
  await expect(page.getByRole('main').getByRole('status')).toBeVisible();

  // the parent is still signed in when the child uses the same browser
  await page.goto('/ar/kids/login');
  await page.getByLabel('اسم الدخول').fill(username);
  await tapPictures(page, PIN);
  await page.getByRole('button', { name: 'ادخل' }).click();
  await expect(page).toHaveURL(/\/ar\/kids$/);

  const names = (await context.cookies()).map((c) => c.name);
  expect(names).not.toContain('mk_at');
  expect(names).not.toContain('mk_rt');
  await page.goto('/ar/parent');
  await expect(page).toHaveURL(/\/ar\/login\?next=/);
});
