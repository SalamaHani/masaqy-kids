import { expect, test } from '@playwright/test';
import { useFreshIp } from './helpers';

useFreshIp();

test('the home page shows the CMS sections in Arabic, right to left', async ({ page }) => {
  await page.goto('/ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page).toHaveTitle('مساقي كيدز | أكاديمية مبتكري المستقبل');
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(
    'نصنع مبتكري المستقبل',
  );
  for (const h of [
    'ما الذي يميز مساقي كيدز؟',
    'مجالاتنا التعليمية',
    'برامج حسب عمر طفلك',
    'الإنجليزية في الحياة اليومية',
  ]) {
    await expect(page.getByRole('heading', { name: h })).toBeVisible();
  }
  // the hero is a slider (INVEX style): main message, schools, smart center, schools & nurseries
  const dots = page.getByRole('tablist').getByRole('tab');
  await expect(dots).toHaveCount(4);
  await dots.nth(2).click();
  await expect(page.getByRole('heading', { name: 'مركز التعلم الذكي' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'إيقاف الحركة' })).toBeVisible();
  // exactly one h1 on the page
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  // structured data for search engines
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(ld['@type']).toBe('EducationalOrganization');
});

test('the main menu reaches every public page and marks the current one', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/ar');
  const nav = page.getByRole('navigation', { name: 'القائمة الرئيسية' }).first();
  for (const [label, path] of [
    ['التعلم الذكي', '/ar/smart-center'],
    ['المدارس والحضانات', '/ar/schools'],
    ['الدورات', '/ar/courses'],
  ] as const) {
    await nav.getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(nav.getByRole('link', { name: label, exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  }
  // «من نحن» opens a mega menu (INVEX style) with the about pages
  await nav.getByRole('button', { name: 'من نحن' }).click();
  await nav.getByRole('link', { name: /الأسئلة الشائعة/ }).click();
  await expect(page).toHaveURL(/\/ar\/faq$/);
  // «البرامج» lists the learning fields; each opens the filtered programs
  await nav.getByRole('button', { name: 'البرامج' }).hover();
  await nav.getByRole('link', { name: 'الروبوتات' }).click();
  await expect(page).toHaveURL(/\/ar\/programs\?field=ROBOTICS$/);
});

test('the mobile menu opens and works', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/ar');
  await page.getByRole('button', { name: 'افتح القائمة' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('button', { name: 'من نحن' }).click();
  await drawer.getByRole('link', { name: 'من نحن', exact: true }).click();
  await expect(page).toHaveURL(/\/ar\/about$/);
  // nothing wider than the screen
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scroll).toBeLessThanOrEqual(390);
});

test('English pages are left to right, with hreflang alternates', async ({ page }) => {
  await page.goto('/en/about');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.locator('link[rel="alternate"][hreflang="ar"]')).toHaveAttribute(
    'href',
    /\/ar\/about$/,
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/en\/about$/);
  await page.getByRole('link', { name: 'العربية' }).first().click();
  await expect(page).toHaveURL(/\/ar\/about$/);
});

test('the smart center lists the apps honestly as coming soon', async ({ page }) => {
  await page.goto('/ar/smart-center');
  await expect(page.getByRole('heading', { name: 'التطبيقات التعليمية' })).toBeVisible();
  await expect(page.getByText('قريبًا')).toHaveCount(8);
  await page.getByRole('link', { name: 'دخول الأطفال' }).click();
  await expect(page).toHaveURL(/\/ar\/kids\/login$/);
});

test('unpublished legal drafts and unknown pages are 404, not listed in the footer or sitemap', async ({
  page,
  request,
}) => {
  expect((await page.goto('/ar/privacy'))?.status()).toBe(404);
  expect((await page.goto('/ar/does-not-exist'))?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'لم نجد هذه الصفحة' })).toBeVisible();

  await page.goto('/ar');
  await expect(
    page.getByRole('contentinfo').getByRole('link', { name: 'سياسة الخصوصية' }),
  ).toHaveCount(0);
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).toContain('/ar/about');
  expect(sitemap).not.toContain('/privacy');
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('Disallow: /ar/kids');
  expect(robots).toContain('Disallow: /ar/admin');
});

test('the footer says who operates the platform', async ({ page }) => {
  await page.goto('/ar');
  await expect(page.getByRole('contentinfo')).toContainText('تديرها شركة إنفكس للتقنية');
});

test('keyboard users can skip straight to the content', async ({ page }) => {
  await page.goto('/ar/about');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'انتقل إلى المحتوى' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);
});
