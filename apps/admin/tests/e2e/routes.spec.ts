import { expect, test, type Page } from '@playwright/test';
import { API_URL } from '../../playwright.e2e.config';
import { login } from './support/login';
import { PNG } from './support/png';

const gpx = (points: [number, number][]) =>
  Buffer.from(
    `<?xml version="1.0"?><gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>${points
      .map(([lat, lon]) => `<trkpt lat="${lat}" lon="${lon}"/>`)
      .join('')}</trkseg></trk></gpx>`,
  );
const upload = (page: Page, buffer: Buffer) =>
  page
    .getByLabel('فایل GPX')
    .setInputFiles({ name: 'route.gpx', mimeType: 'application/gpx+xml', buffer });

/** A rider's token, straight from the API: riders have no admin panel. */
async function riderToken(page: Page, phone: string) {
  const e164 = `+98${phone.slice(1)}`;
  await page.request.post(`${API_URL}/auth/otp/request`, { data: { phone: e164 } });
  const { code } = await (
    await page.request.get(`${API_URL}/dev/otp?phone=${encodeURIComponent(e164)}`)
  ).json();
  const r = await page.request.post(`${API_URL}/auth/otp/verify`, { data: { phone: e164, code } });
  return { authorization: `Bearer ${(await r.json()).accessToken}` };
}

test.describe.serial('curated routes and reviews', () => {
  const stamp = Date.now();
  const title = `مسیر آزمون ${stamp}`;
  let id = '';

  test('editor builds a route from GPX, adds a photo and publishes it', async ({ page }) => {
    await login(page, process.env.E2E_ROUTES_EDITOR_PHONE!);
    await page.getByRole('link', { name: 'مسیرها' }).click();
    await page.getByRole('link', { name: 'مسیر تازه' }).click();
    await page.getByLabel('عنوان').fill(title);
    await page.getByLabel('نشانی انگلیسی').fill(`e2e-${stamp}`);
    await page.getByRole('button', { name: 'ساختن پیش‌نویس' }).click();
    await expect(page).toHaveURL(/\/routes\/[0-9a-f-]{36}$/);
    id = page.url().split('/').at(-1)!;

    // nothing to publish yet
    await page.getByRole('button', { name: 'انتشار' }).click();
    await expect(page.getByText('اول خط مسیر را بکش')).toBeVisible();

    await upload(page, Buffer.from('not a gpx'));
    await expect(page.getByText('در این فایل مسیری پیدا نشد')).toBeVisible();
    await upload(
      page,
      gpx([
        [37.15, 48.98],
        [37.155, 48.99],
        [37.153, 49.0],
        [37.16, 49.02],
      ]),
    );
    await page.getByRole('button', { name: 'ذخیره‌ی خط مسیر' }).click();
    await expect(page.getByTestId('route-distance')).toContainText('۳٫');
    // the test server has only mock heights, so the page must say it doesn't know
    await expect(page.getByTestId('route-heights')).toContainText('نامعلوم');

    await page.getByLabel('توضیح مسیر').fill('برای آزمون');
    await page.getByLabel('کوهستانی').check();
    await page.getByLabel('سختی دستی').selectOption('8.5');
    await page.getByRole('button', { name: 'ذخیره‌ی تغییرات' }).click();
    await expect(page.getByText('ذخیره شد.')).toBeVisible();

    await page
      .getByLabel('فایل عکس')
      .setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
    await page.getByRole('button', { name: 'بارگذاری عکس' }).click();
    const img = page.getByTestId('photo').locator('img');
    await expect(img).toHaveCount(1);
    await expect
      .poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(0);

    expect((await page.request.get(`${API_URL}/routes/${id}`)).status()).toBe(404);
    await page.getByRole('button', { name: 'انتشار' }).click();
    await expect(page.getByTestId('route-status')).toHaveText('منتشرشده');
    const pub = await (await page.request.get(`${API_URL}/routes/${id}`)).json();
    expect(pub).toMatchObject({ title, tags: ['mountain'], difficultyOverride: 8.5, rating: null });
    expect(pub.line).toHaveLength(4);
    expect(pub.photos).toHaveLength(1);
  });

  test('the line can be drawn on the map by clicking', async ({ page }) => {
    await login(page, process.env.E2E_ROUTES_EDITOR2_PHONE!);
    await expect(page.getByTestId('whoami')).toBeVisible();
    await page.goto(`/routes/${id}`);
    const map = page.getByTestId('route-map');
    await expect(map).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
    const before = await page.getByTestId('route-points').textContent();
    await page.getByRole('button', { name: 'کشیدن خط تازه' }).click();
    const box = (await map.boundingBox())!;
    const at = (x: number, y: number) => [box.x + box.width * x, box.y + box.height * y] as const;
    for (const [x, y] of [at(0.2, 0.3), at(0.4, 0.6), at(0.6, 0.35)]) {
      await page.mouse.move(x, y, { steps: 3 });
      await page.mouse.click(x, y);
    }
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('route-points')).toContainText('۳ نقطه');
    expect(await page.getByTestId('route-points').textContent()).not.toBe(before);
    // saving the other fields must not throw the unsaved line away
    await page.getByRole('button', { name: 'ذخیره‌ی تغییرات' }).click();
    await expect(page.getByText('ذخیره شد.', { exact: true })).toBeVisible();
    await expect(page.getByTestId('route-points')).toContainText('۳ نقطه');
    await page.getByRole('button', { name: 'ذخیره‌ی خط مسیر' }).click();
    await expect(page.getByText('خط مسیر ذخیره شد.')).toBeVisible();
    const pub = await (await page.request.get(`${API_URL}/routes/${id}`)).json();
    expect(pub.line).toHaveLength(3);
  });

  test('a review is approved, another one refused with a reason', async ({ page }) => {
    const riders = await Promise.all(
      [process.env.E2E_ROUTES_RIDER_PHONE!, process.env.E2E_ROUTES_RIDER2_PHONE!].map((p) =>
        riderToken(page, p),
      ),
    );
    const texts = [`جاده‌ی خوبی بود ${stamp}`, `تبلیغ ${stamp}`];
    for (const [i, headers] of riders.entries()) {
      const r = await page.request.put(`${API_URL}/routes/${id}/review`, {
        headers,
        data: { stars: i ? 1 : 5, text: texts[i] },
      });
      expect(r.ok()).toBe(true);
    }
    const reviews = async () =>
      (await page.request.get(`${API_URL}/routes/${id}/reviews`)).json() as Promise<{
        rating: unknown;
        items: { text: string }[];
      }>;
    expect(await reviews()).toEqual({ rating: null, items: [] });

    await login(page, process.env.E2E_ROUTES_MOD_PHONE!);
    await page.getByRole('link', { name: 'بررسی نظرها' }).click();
    const good = page.getByTestId('queue-item').filter({ hasText: texts[0]! });
    const bad = page.getByTestId('queue-item').filter({ hasText: texts[1]! });
    await expect(good).toContainText(title);
    await good.getByRole('button', { name: 'تأیید' }).click();
    await expect(good).toHaveCount(0);
    await bad.getByRole('button', { name: 'رد', exact: true }).click();
    await expect(bad.getByRole('alert')).toContainText('دلیل را بنویس');
    await bad.getByLabel(/دلیل رد/).fill('تبلیغ است');
    await bad.getByRole('button', { name: 'رد', exact: true }).click();
    await expect(bad).toHaveCount(0);

    expect(await reviews()).toMatchObject({
      rating: { avg: 5, count: 1 },
      items: [{ text: texts[0] }],
    });
  });

  test('an archived route disappears for riders', async ({ page }) => {
    await login(page, process.env.E2E_ROUTES_EDITOR3_PHONE!);
    await expect(page.getByTestId('whoami')).toBeVisible();
    await page.goto(`/routes/${id}`);
    await page.getByRole('button', { name: 'بایگانی' }).click();
    await expect(page.getByTestId('route-status')).toHaveText('بایگانی‌شده');
    expect((await page.request.get(`${API_URL}/routes/${id}`)).status()).toBe(404);
  });
});
