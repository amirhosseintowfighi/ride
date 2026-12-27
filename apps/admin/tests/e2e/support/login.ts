import { randomInt } from 'node:crypto';
import { toPersianDigits } from '@ride/shared';
import { expect, type Page } from '@playwright/test';
import { API_URL, WEB_API_KEY } from '../../../playwright.e2e.config';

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

/** signs a rider in through the API, from an address of their own: 20 codes an hour is the limit */
export async function riderToken(page: Page, phone: string) {
  const headers = {
    'x-web-key': WEB_API_KEY,
    'x-visitor-ip': `10.${[0, 0, 0].map(() => randomInt(256)).join('.')}`,
  };
  const body = { phone: e164(phone) };
  await page.request.post(`${API_URL}/auth/otp/request`, { headers, data: body });
  const { code } = await (
    await page.request.get(`${API_URL}/dev/otp?phone=${encodeURIComponent(body.phone)}`)
  ).json();
  const r = await page.request.post(`${API_URL}/auth/otp/verify`, {
    headers,
    data: { ...body, code },
  });
  return { authorization: `Bearer ${(await r.json()).accessToken}` };
}
