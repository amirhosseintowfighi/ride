import type { TripSummary } from '@ride/shared';
import { expect, test } from '@playwright/test';
import { API_URL, SITE_URL } from '../../playwright.config';
import { logIn, newPhone, ok, watch } from './helpers';

test('a curated route is planned without an account, then saved, shared and taken back', async ({
  page,
  browser,
}) => {
  const bad = watch(page);
  const phone = newPhone();
  await page.goto('/routes/fuman-masuleh');
  await page.getByRole('link', { name: 'برنامه‌ریزی این مسیر' }).click();
  await expect(page).toHaveURL(/\/plan\?route=fuman-masuleh$/);
  await expect(page.getByTestId('route-points')).toContainText('۱۰ نقطه');
  // the points are spread over the map, not one heap on the country
  const first = page.getByTestId('point-map').getByText('۱', { exact: true });
  const last = page.getByTestId('point-map').getByText('۱۰', { exact: true });
  await expect
    .poll(async () => (await first.boundingBox())!.x - (await last.boundingBox())!.x)
    .toBeGreaterThan(100);
  await page.getByLabel('موتور').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'مسیر را بساز' }).click();

  const plan = page.getByTestId('trip-view');
  await expect(plan).toBeVisible();
  await expect(plan.getByText(/مسیر نمایشی است/)).toBeVisible(); // mock routing says so, first
  await expect(plan.getByTestId('trip-distance')).toContainText('کیلومتر');
  await expect(plan.getByTestId('trip-difficulty')).toContainText('از ۱۰');
  await expect(plan.getByTestId('elevation-chart')).toBeVisible();
  await expect(plan.getByTestId('fuel-range')).toContainText('لیتر');
  await expect(plan.getByText('کالیبره نشده')).toBeVisible();
  await expect(plan.getByRole('heading', { name: 'هوای مسیر' })).toBeVisible();
  await expect(page.getByTestId('ad')).toHaveCount(0);
  const distance = await plan.getByTestId('trip-distance').textContent();

  // the plan is still there after signing in
  await page.getByRole('link', { name: 'ورود و ذخیره' }).click();
  await logIn(page, phone);
  await expect(page).toHaveURL(/\/plan\?route=fuman-masuleh$/);
  await expect(page.getByTestId('trip-distance')).toHaveText(distance!);
  await page.getByLabel('اسم سفر').fill('جمعه، ماسوله');
  await page.getByRole('button', { name: 'ذخیره در حساب' }).click();
  await expect(page).toHaveURL(/\/account\/trips\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('جمعه، ماسوله');
  await expect(page.getByTestId('trip-distance')).toHaveText(distance!);

  await page.getByRole('button', { name: 'ساختن پیوند' }).click();
  const link = await page.getByLabel('پیوند سفر').inputValue();
  expect(link).toMatch(new RegExp(`^${SITE_URL}/t/[\\w-]{16}$`));
  const other = await browser.newContext();
  const guest = await other.newPage();
  await guest.goto(link);
  await expect(guest.getByRole('heading', { level: 1 })).toHaveText('جمعه، ماسوله');

  // the same account and the same link on the phone
  const token = (await page.context().cookies()).find((c) => c.name === 'web_at')!.value;
  const [trip] = await ok<TripSummary[]>(
    await guest.request.get(`${API_URL}/trips`, { headers: { authorization: `Bearer ${token}` } }),
  );
  expect(link.endsWith(trip!.shareSlug!)).toBe(true);

  await page.getByRole('button', { name: 'باطل کردن پیوند' }).click();
  await expect(page.getByRole('button', { name: 'ساختن پیوند' })).toBeVisible();
  expect((await guest.goto(link))!.status()).toBe(404);
  await other.close();

  await page.getByText('حذف این سفر').click();
  await page.getByRole('button', { name: 'حذف برای همیشه' }).click();
  await expect(page).toHaveURL(`${SITE_URL}/account`);
  await expect(page.getByText('هنوز سفری ذخیره نکرده‌ای.')).toBeVisible();
  expect(bad).toEqual([]);
});

test('points: by name, by a tap on the map, removed and turned around', async ({ page }) => {
  await page.goto('/plan');
  const make = page.getByRole('button', { name: 'مسیر را بساز' });
  await expect(make).toBeDisabled();
  const points = page.getByTestId('point');
  await page.getByRole('searchbox', { name: 'نقطه‌ی بعدی' }).fill('ماسوله');
  await page
    .getByTestId('found')
    .getByRole('button', { name: /ماسوله/ })
    .first()
    .click();
  await expect(points).toHaveCount(1);
  await expect(page.getByTestId('point-map')).toHaveAttribute('data-ready', 'true');
  await page.getByTestId('point-map').click({ position: { x: 100, y: 150 } });
  await expect(points).toHaveCount(2);
  await expect(points.nth(1)).toContainText('نقطه‌ی روی نقشه');
  await page.getByRole('button', { name: 'برعکس کردن مسیر' }).click();
  await expect(points.nth(1)).toContainText('ماسوله');
  await expect(make).toBeEnabled();
  await points.nth(0).getByRole('button', { name: /حذف/ }).click();
  await expect(points).toHaveCount(1);
  await expect(make).toBeDisabled();
  await page.reload(); // a page that was left by accident is not a trip lost
  await expect(points).toHaveCount(1);
});

test('account: sign in, a session that renews itself, deletion link, sign out', async ({
  page,
  context,
}) => {
  const phone = newPhone();
  await page.goto('/account');
  await expect(page).toHaveURL(/\/account\/login/);
  await page.getByLabel('شماره موبایل').fill('123');
  await page.getByRole('button', { name: 'ارسال کد' }).click();
  await expect(page.locator('p[role=alert]')).toHaveText('شماره موبایل معتبر نیست.');
  await logIn(page, phone);
  await expect(page).toHaveURL(`${SITE_URL}/account`);
  await expect(page.getByTestId('ad')).toHaveCount(0);
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);

  const jar = await context.cookies(SITE_URL);
  expect(jar.length).toBeGreaterThan(0);
  expect(jar.every((c) => c.httpOnly && c.sameSite === 'Lax')).toBe(true);
  await context.clearCookies({ name: 'web_at' }); // it has run out
  await page.goto('/account');
  await expect(page.getByTestId('account-phone')).toContainText('۰۹۹۹');

  const gone = page.getByRole('link', { name: 'حذف حساب' });
  await expect(gone).toHaveAttribute('href', `${API_URL}/account/delete`);
  await page.getByRole('button', { name: 'خروج' }).click();
  await expect(page).toHaveURL(SITE_URL);
  await page.goto('/account');
  await expect(page).toHaveURL(/\/account\/login/);
});

test('signing in never leads to another site', async ({ page }) => {
  await page.goto(`/account/login?next=${encodeURIComponent('//example.com/x')}`);
  await logIn(page, newPhone());
  await expect(page).toHaveURL(`${SITE_URL}/account`);
});
