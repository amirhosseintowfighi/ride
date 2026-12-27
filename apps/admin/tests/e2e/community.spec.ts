import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { API_URL } from '../../playwright.e2e.config';
import { login, riderToken } from './support/login';

// open desert and a random spot, so runs don't meet each other's hazards
const at = { lat: 32 + Math.random(), lon: 56 + Math.random() };
const report = (page: Page, headers: Record<string, string>, type: string, lat = at.lat) =>
  page.request.post(`${API_URL}/hazards`, {
    headers,
    data: { id: randomUUID(), type, lat, lon: at.lon, reportedAt: new Date().toISOString() },
  });

test('a moderator removes one hazard and keeps another', async ({ page }) => {
  const rider = await riderToken(page, process.env.E2E_HAZARD_RIDER_PHONE!);
  const oil = (await (await report(page, rider, 'oil')).json()).id as string;
  const gravel = (await (await report(page, rider, 'gravel')).json()).id as string;
  await login(page, process.env.E2E_HAZARD_MOD_PHONE!);
  await page.getByRole('link', { name: 'خطرها' }).click();
  const card = (id: string) => page.locator(`[data-hazard="${id}"]`);
  await expect(card(oil)).toContainText('روغن یا لغزنده');
  await card(oil).getByRole('button', { name: 'برداشتن از نقشه' }).click();
  await expect(card(oil)).toHaveCount(0);
  await card(gravel).getByRole('button', { name: 'تأیید' }).click();
  await expect(card(gravel)).toHaveCount(0);
  const live = await page.request.get(
    `${API_URL}/hazards?bbox=${at.lon - 0.002},${at.lat - 0.002},${at.lon + 0.002},${at.lat + 0.002}`,
    { headers: rider },
  );
  expect(((await live.json()) as { id: string }[]).map((h) => h.id)).toEqual([gravel]);
  // accounts and the audit log are not for moderators
  await expect(page.getByRole('link', { name: 'کاربران' })).toHaveCount(0);
  await page.goto('/users');
  await expect(page.getByText('فقط مدیر کل')).toBeVisible();
});

test('a superadmin bans a rider, sees it in the log, and lets them in again', async ({ page }) => {
  const phone = process.env.E2E_BANNED_RIDER_PHONE!;
  const rider = await riderToken(page, phone);
  const me = () => page.request.get(`${API_URL}/me`, { headers: rider });
  const { id } = (await (await me()).json()) as { id: string };
  await login(page, process.env.E2E_SUPERADMIN_PHONE!);
  await page.getByRole('link', { name: 'کاربران' }).click();
  await page.getByLabel('شماره یا نام').fill(phone);
  await page.getByRole('button', { name: 'جست‌وجو' }).click();
  const row = page.getByTestId('user');
  await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: 'مسدود کردن' }).click();
  await expect(row.getByRole('alert')).toContainText('دلیل را بنویس');
  await row.getByLabel('دلیل').fill('گزارش دروغ');
  await row.getByRole('button', { name: 'مسدود کردن' }).click();
  await expect(row).toContainText('مسدود');
  await expect(row).toContainText('گزارش دروغ');
  expect((await me()).status()).toBe(403);

  await row.getByRole('link', { name: 'سابقه' }).click();
  await expect(page.getByTestId('audit-entry').first()).toContainText('گزارش دروغ');
  await page.goBack();
  await row.getByRole('button', { name: 'فعال کردن' }).click();
  await expect(row.getByRole('button', { name: 'مسدود کردن' })).toBeVisible();
  expect((await me()).status()).toBe(200);
  await page.goto(`/audit?entityId=${id}`);
  await expect(page.getByTestId('audit-entry')).toHaveCount(2);
});

test('the numbers of the last days', async ({ page }) => {
  await login(page, process.env.E2E_ANALYTICS_MOD_PHONE!);
  await page.getByRole('link', { name: 'آمار' }).click();
  await expect(page.getByRole('heading', { name: 'آمار' })).toBeVisible();
  await expect(page.getByTestId('chart')).toHaveCount(4);
  await expect(page.getByTestId('chart').first().locator('svg').first()).toBeVisible();
  await expect(page.getByTestId('ads-journal')).toContainText('سفرهای ثبت‌شده');
  await page.getByRole('link', { name: '۷ روز' }).click();
  await page.getByText('جدول عددها').click();
  await expect(page.getByTestId('day-row')).toHaveCount(7);
});
