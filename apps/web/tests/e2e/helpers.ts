import { randomInt } from 'node:crypto';
import { expect, request, type APIRequestContext, type Page } from '@playwright/test';
import { API_URL, SITE_URL } from '../../playwright.config';

export const newPhone = () => `0999${String(randomInt(0, 1e7)).padStart(7, '0')}`;
const e164 = (phone: string) => `+98${phone.slice(1)}`;

/** the code that was "sent" to this phone last */
export async function codeFor(api: APIRequestContext, phone: string): Promise<string> {
  const r = await api.get(`${API_URL}/dev/otp?phone=${encodeURIComponent(e164(phone))}`);
  return (await ok<{ code: string }>(r)).code;
}

/** the login form, from wherever the page has sent us to it */
export async function logIn(page: Page, phone: string) {
  await expect(page).toHaveURL(/\/account\/login/);
  await page.getByLabel('شماره موبایل').fill(phone);
  await page.getByRole('button', { name: 'ارسال کد' }).click();
  const code = page.getByLabel('کد ورود');
  await expect(code).toBeVisible();
  await code.fill(await codeFor(page.request, phone));
  await page.getByRole('button', { name: 'ورود', exact: true }).click();
}

export async function signIn(phone: string): Promise<APIRequestContext> {
  const open = await request.newContext({ baseURL: API_URL });
  await open.post('/auth/otp/request', { data: { phone: e164(phone) } });
  const code = await codeFor(open, phone);
  const r = await open.post('/auth/otp/verify', { data: { phone: e164(phone), code } });
  const { accessToken } = await r.json();
  await open.dispose();
  return request.newContext({
    baseURL: API_URL,
    extraHTTPHeaders: { authorization: `Bearer ${accessToken}` },
  });
}
export async function ok<T = null>(r: Awaited<ReturnType<APIRequestContext['get']>>): Promise<T> {
  expect(r.ok(), `${r.url()} ${r.status()} ${r.ok() ? '' : await r.text()}`).toBe(true);
  return (r.status() === 204 ? null : await r.json()) as T;
}

/** anything the page asks of somebody else, or that the browser refused */
export function watch(page: Page) {
  const bad: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(SITE_URL) && !/^(data|blob):/.test(r.url())) bad.push(r.url());
  });
  page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
  page.on('pageerror', (e) => bad.push(String(e)));
  return bad;
}

// 64×64 solid PNG generated for the test (not a real place photo)
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAT0lEQVR42u3PQQkAAAgEsItjRCMaywi+hcEKLNP1WgQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQELgsA5oFL7wUmagAAAABJRU5ErkJggg==',
  'base64',
);
