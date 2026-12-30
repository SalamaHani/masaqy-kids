import { expect, test } from '@playwright/test';
import { linkFromMail, login, PASSWORD, register, uniqueEmail, useFreshIp } from './helpers';

useFreshIp();

test('a parent signs up, activates from the email, signs in and out (Arabic, RTL)', async ({
  page,
  context,
}) => {
  const email = uniqueEmail('parent');
  await register(page, email);
  await expect(page).toHaveURL(/\/ar\/check-email$/);
  await expect(page.getByRole('heading', { name: 'تحقق من بريدك' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');

  // not active yet: sign-in is refused with a clear message and a resend option
  await login(page, email);
  await expect(page.getByRole('main').getByRole('alert')).toContainText('لم يُفعَّل حسابك بعد');
  await expect(page.getByRole('button', { name: 'أرسل رابط التفعيل مرة أخرى' })).toBeVisible();

  // the link from the real email; opening it changes nothing until the button is pressed
  const link = await linkFromMail(email, 'فعّل حسابك');
  expect(link).toContain('/ar/verify-email?token=');
  await page.goto(link);
  await page.getByRole('button', { name: 'فعّل حسابي' }).click();
  await expect(page.getByRole('main').getByRole('status')).toContainText('تم تفعيل حسابك');

  await login(page, email);
  await expect(page).toHaveURL(/\/ar\/parent$/);
  await expect(page.getByRole('heading', { name: 'أهلًا سارة القحطاني' })).toBeVisible();
  await page.goto('/ar/account');
  await expect(page.getByText('+966501234567')).toBeVisible(); // 05… was stored as E.164

  // tokens live in httpOnly cookies only
  const cookies = await context.cookies();
  const at = cookies.find((c) => c.name === 'mk_at');
  const rt = cookies.find((c) => c.name === 'mk_rt');
  expect(at?.httpOnly).toBe(true);
  expect(rt?.httpOnly).toBe(true);
  expect(await page.evaluate(() => document.cookie)).not.toContain('mk_');

  // a signed-in user is sent away from the login page
  await page.goto('/ar/login');
  await expect(page).toHaveURL(/\/ar\/parent$/);

  await page.getByRole('button', { name: 'تسجيل الخروج' }).click();
  await expect(page).toHaveURL(/\/ar\/login$/);
  await page.goto('/ar/account');
  await expect(page).toHaveURL(/\/ar\/login\?next=%2Far%2Faccount$/);
});

test('an expired access token is renewed silently from the refresh cookie', async ({
  page,
  context,
}) => {
  const email = uniqueEmail('refresh');
  await register(page, email);
  await page.goto(await linkFromMail(email, 'فعّل حسابك'));
  await page.getByRole('button', { name: 'فعّل حسابي' }).click();
  await expect(page.getByRole('main').getByRole('status')).toBeVisible();
  await login(page, email);
  await expect(page).toHaveURL(/\/ar\/parent$/);

  const before = (await context.cookies()).find((c) => c.name === 'mk_rt')!.value;
  // simulate the 15-minute access token running out
  await context.clearCookies({ name: 'mk_at' });
  await page.goto('/ar/account');
  await expect(page.getByRole('heading', { name: /أهلًا/ })).toBeVisible();
  const after = await context.cookies();
  expect(after.find((c) => c.name === 'mk_at')).toBeDefined();
  expect(after.find((c) => c.name === 'mk_rt')!.value).not.toBe(before); // rotated
});

test('sign-up errors are shown next to the fields and typed values are kept', async ({ page }) => {
  await page.goto('/ar/register');
  await page.getByLabel('الاسم الكامل').fill('سارة');
  await page.getByLabel('البريد الإلكتروني').fill('not-an-email');
  await page.getByLabel('رقم الجوال').fill('123');
  await page.getByRole('textbox', { name: 'كلمة المرور', exact: true }).fill(PASSWORD);
  await page.getByLabel('أعد كتابة كلمة المرور').fill('Different-pass-2026');
  await page.getByRole('button', { name: 'أنشئ الحساب' }).click();

  await expect(page.getByText('اكتب بريدًا إلكترونيًا صحيحًا')).toBeVisible();
  await expect(page.getByText('اكتب رقم جوال صحيحًا')).toBeVisible();
  await expect(page.getByText('كلمتا المرور غير متطابقتين')).toBeVisible();
  await expect(page.getByText('يجب الموافقة على شروط الاستخدام')).toBeVisible();
  await expect(page.getByLabel('الاسم الكامل')).toHaveValue('سارة');
  await expect(page.getByLabel('البريد الإلكتروني')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('textbox', { name: 'كلمة المرور', exact: true })).toHaveValue(''); // passwords are never echoed back
});

test('wrong password shows one neutral message', async ({ page }) => {
  await login(page, uniqueEmail('nobody'), 'Wrong-pass-2026');
  await expect(page.getByRole('main').getByRole('alert')).toHaveText(
    'البريد أو كلمة المرور غير صحيحة.',
  );
});

test('forgot password → email link → new password → sign in (English, LTR)', async ({ page }) => {
  const email = uniqueEmail('reset');
  await register(page, email);
  await page.goto(await linkFromMail(email, 'فعّل حسابك'));
  await page.getByRole('button', { name: 'فعّل حسابي' }).click();
  await expect(page.getByRole('main').getByRole('status')).toBeVisible();

  await page.goto('/en/forgot-password');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send link' }).click();
  await expect(page.getByRole('main').getByRole('status')).toContainText(
    'If this email is registered',
  );

  // the account's language is Arabic, so the email and its link are Arabic
  const link = await linkFromMail(email, 'إعادة تعيين كلمة المرور');
  await page.goto(link);
  await page.getByLabel('كلمة المرور الجديدة').fill('Brand-new-pass-77');
  await page.getByLabel('أعد كتابة كلمة المرور').fill('Brand-new-pass-77');
  await page.getByRole('button', { name: 'احفظ كلمة المرور' }).click();
  await expect(page.getByRole('main').getByRole('status')).toContainText('تم حفظ كلمة المرور');

  await login(page, email, 'Brand-new-pass-77');
  await expect(page).toHaveURL(/\/ar\/parent$/);
});

test('the open-redirect trick in ?next= is ignored', async ({ page }) => {
  const email = uniqueEmail('next');
  await register(page, email);
  await page.goto(await linkFromMail(email, 'فعّل حسابك'));
  await page.getByRole('button', { name: 'فعّل حسابي' }).click();
  await expect(page.getByRole('main').getByRole('status')).toBeVisible();

  await page.goto('/ar/login?next=https://evil.example/steal');
  await page.getByLabel('البريد الإلكتروني').fill(email);
  await page.getByRole('textbox', { name: 'كلمة المرور', exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'دخول' }).click();
  await expect(page).toHaveURL(/localhost:3100\/ar\/account$/);
});
