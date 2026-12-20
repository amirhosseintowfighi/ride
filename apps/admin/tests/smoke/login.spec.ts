import { expect, test } from '@playwright/test';

test('unauthenticated visit lands on the Persian RTL login page', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('ورود مدیران');
});

test('login shows an honest error when the API is unreachable', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('شماره موبایل').fill('09121234567');
  await page.getByRole('button', { name: 'ارسال کد' }).click();
  await expect(page.locator('main').getByRole('alert')).toContainText('سرور در دسترس نیست');
});

test('login rejects an invalid phone number before calling the API', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('شماره موبایل').fill('02112345678');
  await page.getByRole('button', { name: 'ارسال کد' }).click();
  await expect(page.locator('main').getByRole('alert')).toContainText('شماره موبایل معتبر نیست');
});
