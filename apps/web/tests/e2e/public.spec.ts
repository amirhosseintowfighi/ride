import { randomInt, randomUUID } from 'node:crypto';
import { tehranDay, type AdsOverview, type Place } from '@ride/shared';
import { mapColours } from '@ride/ui';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { API_URL, SITE_URL } from '../../playwright.config';
import { ok, asStaff, watch } from './helpers';

const today = tehranDay(Date.now());
const word = `آزمون${String(Date.now()).replace(/\d/g, (d) => 'ابپتجچدرزس'[Number(d)]!)}`;
let staff: APIRequestContext;
/** `paid` is sponsored and comes last by name; `free` is not */
const id = { paid: '', free: '' };
let trip = '';

test.beforeAll(async () => {
  staff = await asStaff('EDITOR');
  // far from the seeded places, in the desert, so the map shows these two and nothing else
  const at = { lat: 33.5 + Math.random() / 10, lon: 55 + Math.random() / 10 };
  const place = async (name: string, dLat: number, over = {}) =>
    (
      await ok<{ id: string }>(
        await staff.post('/admin/places', {
          data: { categoryKey: 'repair', name, lat: at.lat + dLat, lon: at.lon, ...over },
        }),
      )
    ).id;
  id.free = await place(`${word} الف`, 0.01, {
    phone: '021-5550100',
    openingHours: 'Sa-Th 08:00-20:00',
    address: 'نشانی آزمایشی',
  });
  id.paid = await place(`${word} ی`, 0);
  await ok(
    await staff.put(`/admin/places/${id.paid}/sponsorship`, {
      data: { label: 'پنچرگیری سیار', startsOn: today, endsOn: today },
    }),
  );
  const plan = await ok<{ planId: string }>(
    await staff.post('/trips/plan', {
      data: {
        waypoints: [
          { lat: 37.28, lon: 49.58 },
          { lat: 37.15, lon: 48.99 },
        ],
      },
    }),
  );
  const saved = randomUUID();
  await ok(
    await staff.put(`/trips/${saved}`, { data: { planId: plan.planId, title: `${word} سفر` } }),
  );
  trip = (await ok<{ slug: string }>(await staff.post(`/trips/${saved}/share`))).slug;
});
test.afterAll(async () => {
  for (const p of [id.free, id.paid]) if (p) await staff.delete(`/admin/places/${p}`);
  await staff.dispose();
});

const views = async (event: 'views' | 'clicks') => {
  const { places } = await ok<AdsOverview>(await staff.get('/admin/ads'));
  return places.find((p) => p.placeId === id.paid)![event];
};

test('home: search and the routes, all from our own server', async ({ page }) => {
  const bad = watch(page);
  const res = await page.goto('/');
  expect(res!.headers()['content-security-policy']).toContain("default-src 'self'");
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByTestId('route-row')).toHaveCount(5);
  await page.getByRole('searchbox').fill('ماسوله');
  await page.getByRole('button', { name: 'بگرد' }).click();
  await expect(page).toHaveURL(/\/search\?q=/);
  await expect(page.getByRole('link', { name: 'فومن به ماسوله' })).toBeVisible();
  expect(bad).toEqual([]);
});

test('search finds an Arabic spelling, marks the sponsor and does not lift it', async ({
  page,
}) => {
  await page.goto(`/search?q=${encodeURIComponent(word.replace('آ', 'ا'))}`);
  const hits = page.getByTestId('hit');
  await expect(hits).toHaveCount(2);
  await expect(hits.nth(0)).toContainText(`${word} الف`);
  await expect(hits.nth(0)).not.toContainText('سپانسری');
  await expect(hits.nth(1).getByTestId('sponsored-mark')).toContainText('سپانسری');
  await expect(hits.nth(1)).toContainText('پنچرگیری سیار');
  await expect.poll(() => views('views')).toBeGreaterThan(0);
  await page.goto('/search?q=qqqqqq');
  await expect(page.getByTestId('nothing')).toBeVisible();
});

test('search works without scripts', async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto(SITE_URL);
  await page.getByRole('searchbox').fill(word);
  await page.getByRole('button', { name: 'بگرد' }).click();
  await expect(page.getByTestId('hit')).toHaveCount(2);
  await ctx.close();
});

test('a place: facts, contacts, link previews, one labelled ad at the end', async ({ page }) => {
  const bad = watch(page);
  await page.goto(`/places/${id.free}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${word} الف`);
  await expect(page.getByText('تعمیرگاه، تأییدنشده')).toBeVisible();
  await expect(page.getByText('شنبه تا پنجشنبه: ۰۸:۰۰ تا ۲۰:۰۰')).toBeVisible();
  await expect(page.getByRole('link', { name: '۰۲۱-۵۵۵۰۱۰۰' })).toHaveAttribute(
    'href',
    'tel:0215550100',
  );
  await expect(page.getByTestId('rating')).toHaveText('هنوز امتیازی ندارد');
  await expect(page.getByTestId('sponsored-mark')).toHaveCount(0);

  const url = `${SITE_URL}/places/${id.free}`;
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', url);
  const image = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(image).toBe(`${SITE_URL}/og/places/${id.free}`);
  const png = await page.request.get(image!);
  expect(png.headers()['content-type']).toBe('image/png');
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(ld).toMatchObject({ '@type': 'Place', telephone: '021-5550100' });
  expect(ld).not.toHaveProperty('aggregateRating'); // nobody has rated it

  const ad = page.getByTestId('ad');
  await expect(ad).toContainText('تبلیغ');
  await expect(ad).toHaveAttribute('rel', /sponsored/);
  const seen = page.waitForRequest(
    (r) => r.method() === 'POST' && r.url().endsWith('/api/ads/place_detail'),
  );
  await ad.scrollIntoViewIfNeeded();
  expect((await seen).postDataJSON()).toMatchObject({ event: 'view' });
  expect(bad).toEqual([]);
});

test('a sponsored place says so and counts who opens it', async ({ page }) => {
  await page.goto(`/places/${id.paid}`);
  await expect(page.getByTestId('sponsored-mark')).toContainText('پنچرگیری سیار');
  await expect(page.getByText('تعمیرگاه، تأییدنشده')).toBeVisible(); // money buys no badge
  await expect.poll(() => views('clicks')).toBeGreaterThan(0);
});

test('the map: categories, a card, the sponsor label, and no ad', async ({ page }) => {
  const bad = watch(page);
  const { lat, lon } = await ok<Place>(await staff.get(`/places/${id.paid}`));
  await page.goto(`/map?at=${lat},${lon},14&place=${id.paid}`);
  await expect(page.getByTestId('map')).toHaveAttribute('data-state', 'ok');
  const card = page.getByTestId('place-card');
  await expect(card).toContainText(`${word} ی`);
  await expect(card).toContainText('سپانسری');
  await expect(page.getByTestId('map').getByText('سپانسری', { exact: true })).toHaveCount(1);
  // names are drawn at this height
  await expect(page.getByTestId('map').getByText(`${word} الف`)).toBeVisible();
  await expect(page.getByTestId('ad')).toHaveCount(0);

  await page.getByRole('button', { name: 'پمپ‌بنزین' }).click();
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId('map').getByText(`${word} الف`)).toHaveCount(0);
  await page.getByRole('button', { name: 'تعمیرگاه' }).click();
  await expect(page.getByTestId('map').getByText(`${word} الف`)).toBeVisible();

  // a tap in the middle, where the place is
  const box = (await page.getByTestId('map').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(card).toContainText(`${word} ی`);
  await card.getByRole('link', { name: 'مشخصات و نظرها' }).click();
  await expect(page).toHaveURL(new RegExp(`/places/${id.paid}`));
  expect(bad).toEqual([]);
});

test('the map follows the browser: dark names on a light map, light names on a dark one', async ({
  page,
}) => {
  const { lat, lon } = await ok<Place>(await staff.get(`/places/${id.paid}`));
  for (const [colorScheme, colour] of [
    ['light', mapColours.light.name],
    ['dark', mapColours.dark.name],
  ] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto(`/map?at=${lat},${lon},14`);
    const rgb = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16)).join(', ');
    await expect(page.getByTestId('map').getByText(`${word} الف`)).toHaveCSS(
      'color',
      `rgb(${rgb})`,
    );
  }
});

test('a curated route: difficulty with its source, the line, reviews, preview', async ({
  page,
}) => {
  await page.goto('/routes');
  await page.getByRole('link', { name: /فومن به ماسوله/ }).click();
  await expect(page).toHaveURL(/\/routes\/fuman-masuleh$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('فومن به ماسوله');
  await expect(page.getByTestId('difficulty-note')).toContainText('خودکار');
  await expect(page.getByText(/این مسیر نمونه/)).toBeVisible(); // seeded: nobody of ours rode it
  await expect(page.getByTestId('line-map')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('rating')).toBeVisible();
  await expect(page.getByTestId('ad')).toContainText('تبلیغ');
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    'content',
    `${SITE_URL}/og/routes/fuman-masuleh`,
  );
});

test('a trip shared from the phone opens here, and says that it is a demo', async ({ page }) => {
  const res = await page.goto(`${API_URL}/t/${trip}`); // the address phones share
  expect(res!.status()).toBe(200);
  await expect(page).toHaveURL(`${SITE_URL}/t/${trip}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${word} سفر`);
  await expect(page.getByText(/مسیر نمایشی است/)).toBeVisible();
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
  await expect(page.getByTestId('ad')).toHaveCount(0);
  expect((await page.goto('/t/nothing-here'))!.status()).toBe(404);
});

test('the terms are one tap away on every page, and say they are a draft', async ({ page }) => {
  const paths = ['/', '/map', '/plan', '/routes', '/search?q=x', `/places/${id.free}`];
  for (const path of [...paths, '/account/login', '/nothing-here']) {
    await page.goto(path);
    const link = page.getByRole('contentinfo').getByRole('link', { name: 'شرایط سپانسری' });
    await expect(link, path).toHaveAttribute('href', '/terms');
  }
  await page.goto('/terms');
  await expect(page.getByText('پیش‌نویس — در حال بازبینی حقوقی')).toBeVisible();
  await expect(page.getByText('دوازده ماه')).toBeVisible();
  await expect(page.getByText('خودکار تمدید نمی‌شود')).toBeVisible();
});

test('sitemap, robots, 404 and what the proxies refuse', async ({ request }) => {
  const map = await (await request.get('/sitemap.xml')).text();
  expect(map).toContain(`<loc>${SITE_URL}/routes/fuman-masuleh</loc>`);
  // not https = not the real site: stay out of search engines
  expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /');
  for (const path of [
    '/places/nope',
    '/places/00000000-0000-4000-8000-000000000000',
    '/routes/nope',
    '/media/../admin/users',
    '/media/photos/%2e%2e%2f%2e%2e%2fadmin/thumb',
    '/og/users/1',
    '/api/ads/journal',
  ])
    expect((await request.get(path)).status(), path).toBe(404);
  expect((await request.get('/basemap/overview/x.pmtiles')).status()).toBe(400);
});

test('a made-up address in front does not get around the search limit', async ({ request }) => {
  const mine = `10.77.${randomInt(250)}.${randomInt(250)}`;
  const ask = (headers: Record<string, string>) => request.get('/search?q=x', { headers });
  const bodies: string[] = [];
  for (let i = 0; i < 7; i++)
    bodies.push(
      ...(await Promise.all(
        Array.from({ length: 10 }, async (_, j) =>
          (await ask({ 'x-forwarded-for': `9.9.${i}.${j}, ${mine}` })).text(),
        ),
      )),
    );
  const stopped = bodies.filter((b) => b.includes('زیاد جست‌وجو کردی')).length;
  expect(stopped).toBe(10); // 60 a minute
  // somebody else is not held up by it
  expect(await (await ask({ 'x-forwarded-for': `${mine}, 10.78.1.1` })).text()).not.toContain(
    'زیاد جست‌وجو کردی',
  );
});
