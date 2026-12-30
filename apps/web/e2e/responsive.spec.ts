import { expect, test } from '@playwright/test';
import { useFreshIp } from './helpers';

useFreshIp();

const PAGES = [
  '',
  '/about',
  '/programs',
  '/programs/ai-school',
  '/smart-center',
  '/contact',
  '/faq',
  '/login',
  '/register',
];

// §14/§15: Arabic is right-to-left, English left-to-right, and nothing spills sideways on a phone
for (const lang of ['ar', 'en'] as const) {
  test(`${lang}: direction is right and pages fit a 360px phone`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 360, height: 740 });
    for (const p of PAGES) {
      const res = await page.goto(`/${lang}${p}`);
      expect(res?.status(), p).toBe(200);
      await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${lang}${p} is ${overflow}px wider than the screen`).toBeLessThanOrEqual(1);
    }
  });
}

test('the main menu opens on a phone and links work', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/ar');
  await page.getByRole('button', { name: 'افتح القائمة' }).click();
  const menu = page.getByRole('dialog');
  await expect(menu).toBeVisible();
  await menu.getByRole('link', { name: 'التعلم الذكي' }).click();
  await expect(page).toHaveURL(/\/ar\/smart-center$/);
});
