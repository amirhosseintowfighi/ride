import { jalaliDayNumeric, tehranDay } from '@ride/shared';
import { expect, test } from '@playwright/test';
import { API_URL } from '../../playwright.e2e.config';
import { api } from './global-setup';
import { login, riderToken } from './support/login';

// the whole run signs in from one address, and that has a limit per hour
test.afterAll(() => void api('dev:reset-rate-limits'));

const today = tehranDay(Date.now());

test('an ad is sold, counted, moved out of its dates and deleted', async ({ page }) => {
  const rider = await riderToken(page, process.env.E2E_ADS_RIDER_PHONE!);
  const name = `فروشگاه E2E ${Date.now()}`;
  await login(page, process.env.E2E_ADS_EDITOR_PHONE!);
  await page.getByRole('link', { name: 'تبلیغ‌ها' }).click();
  await page.getByText('تبلیغ تازه').click();
  const form = page.getByTestId('new-ad');
  await form.getByLabel('سفارش‌دهنده').fill(name);
  await form.getByLabel('عنوان').fill('کلاه ایمنی');
  await form.getByLabel('پیوند').fill('http://example.com');
  await form.getByLabel('خلاصه‌ی سفر ثبت‌شده').check();
  await form.getByLabel('از روز').fill(jalaliDayNumeric(today));
  await form.getByLabel('تا روز').fill('۱۴۰۵/۱۳/۰۱');
  await form.getByRole('button', { name: 'ثبت تبلیغ' }).click();
  await expect(form.getByText(/باید با https/)).toBeVisible();
  await expect(form.getByText(/تاریخ شمسی بنویس/)).toBeVisible();
  // what was typed is still there
  await expect(form.getByLabel('سفارش‌دهنده')).toHaveValue(name);
  await form.getByLabel('پیوند').fill('https://example.com');
  await form.getByLabel('تا روز').fill(jalaliDayNumeric(today));
  await form.getByRole('button', { name: 'ثبت تبلیغ' }).click();

  const row = page.getByTestId('ad').filter({ hasText: name });
  await expect(row).toContainText('در حال نمایش');
  const ad = await (
    await page.request.get(`${API_URL}/ads/ride_summary`, { headers: rider })
  ).json();
  expect(ad.advertiser).toBe(name);
  for (const event of ['view', 'click'])
    await page.request.post(`${API_URL}/ads/ride_summary/events`, {
      headers: rider,
      data: { id: ad.id, event },
    });
  await page.reload();
  await expect(row).toContainText('۱ بار دیده شد');
  await expect(row).toContainText('۱ بار باز شد');

  await row.getByText('تغییر').click();
  await row.getByLabel('از روز').fill('۱۴۰۵/۰۱/۰۱');
  await row.getByLabel('تا روز').fill('۱۴۰۵/۰۱/۰۲');
  await row.getByRole('button', { name: 'ذخیره' }).click();
  await expect(row).toContainText('تمام شده');
  await row.getByRole('button', { name: 'حذف' }).click();
  await expect(row).toHaveCount(0);

  // a slot can be switched off
  const slot = page.getByTestId('slot-ride_summary');
  await slot.getByRole('button', { name: 'خاموش کن' }).click();
  await expect(slot).toContainText('خاموش است');
  const off = await page.request.get(`${API_URL}/ads/ride_summary`, { headers: rider });
  expect(await off.json()).toBeNull();
  await slot.getByRole('button', { name: 'روشن کن' }).click();
  await expect(slot).toContainText('روشن است');
});

test('a place is sponsored with a label and dates, and set free again', async ({ page }) => {
  const rider = await riderToken(page, process.env.E2E_ADS_RIDER2_PHONE!);
  await login(page, process.env.E2E_ADS_EDITOR2_PHONE!);
  await expect(page.getByTestId('whoami')).toBeVisible();
  await page.goto('/places?category=attraction'); // no other test touches these
  await page.locator('tbody a').first().click();
  await page.waitForURL(/\/places\/[0-9a-f-]{36}$/);
  const panel = page.getByTestId('sponsor');
  const id = page.url().split('/').pop()!;
  await panel.getByLabel('متن کنار نشان').fill('صبحانه از ۶ صبح');
  await panel.getByLabel('از روز').fill(jalaliDayNumeric(today));
  await panel.getByLabel('تا روز').fill(jalaliDayNumeric(today));
  await panel.getByRole('button', { name: 'ذخیره' }).click();
  await expect(panel).toContainText('در حال نمایش');
  const live = async () =>
    (await page.request.get(`${API_URL}/sponsored-places`, { headers: rider })).json();
  expect(await live()).toContainEqual(
    expect.objectContaining({ placeId: id, label: 'صبحانه از ۶ صبح', endsOn: today }),
  );
  await page.getByRole('link', { name: 'تبلیغ‌ها' }).click();
  await expect(page.getByTestId(`sponsored-${id}`)).toContainText('صبحانه از ۶ صبح');
  await page.goBack();
  await panel.getByRole('button', { name: 'برداشتن نشان' }).click();
  await expect(panel.getByRole('button', { name: 'برداشتن نشان' })).toHaveCount(0);
  expect((await live()).some((s: { placeId: string }) => s.placeId === id)).toBe(false);
});
