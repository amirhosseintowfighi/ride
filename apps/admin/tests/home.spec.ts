import { expect, test } from '@playwright/test';

test('admin shell renders in Persian, RTL, with honest API-down state', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('پنل مدیریت');
  await expect(page.getByRole('status')).toContainText('در دسترس نیست');
  // Jalali date with Persian digits
  await expect(page.locator('header p')).toHaveText(/^[۰-۹]+ [آ-ی]+ [۰-۹]{4}$/);
});
