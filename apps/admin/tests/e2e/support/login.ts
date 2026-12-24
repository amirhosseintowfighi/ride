import { toPersianDigits } from '@ride/shared';
import { expect, type Page } from '@playwright/test';
import { API_URL } from '../../../playwright.e2e.config';

const e164 = (local: string) => `+98${local.slice(1)}`;

export async function login(page: Page, phone: string) {
  await page.goto('/login');
  // Persian digits on purpose: riders and staff type them
  await page.getByLabel('شماره موبایل').fill(toPersianDigits(phone));
  await page.getByRole('button', { name: 'ارسال کد' }).click();
  await expect(page.getByLabel('کد ورود')).toBeVisible();
  const res = await page.request.get(`${API_URL}/dev/otp?phone=${encodeURIComponent(e164(phone))}`);
  expect(res.ok()).toBe(true);
  const { code } = (await res.json()) as { code: string };
  await page.getByLabel('کد ورود').fill(code);
  await page.getByRole('button', { name: 'ورود' }).click();
}

/** signs a rider in through the API */
export async function riderToken(page: Page, phone: string) {
  const e164 = `+98${phone.slice(1)}`;
  await page.request.post(`${API_URL}/auth/otp/request`, { data: { phone: e164 } });
  const { code } = await (
    await page.request.get(`${API_URL}/dev/otp?phone=${encodeURIComponent(e164)}`)
  ).json();
  const r = await page.request.post(`${API_URL}/auth/otp/verify`, { data: { phone: e164, code } });
  return { authorization: `Bearer ${(await r.json()).accessToken}` };
}
