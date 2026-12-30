import { expect, test, type Page } from '@playwright/test';
import { API_URL } from '../../playwright.e2e.config';
import { login, riderToken } from './support/login';
import { PNG } from './support/png';

const run = Date.now().toString(36);
const BUSINESS = `موتورسازی ${run}`;
const PLACE = `تعمیرگاه ${run}`;
const at = { lat: 33 + Math.random(), lon: 58 + Math.random() };

test('staff check a business, its new place and its answer to a review', async ({
  page,
  browser,
}) => {
  const owner = await riderToken(page, process.env.E2E_OWNER_PHONE!);
  const send = async (method: string, path: string, headers: object, data?: object) => {
    const r = await page.request.fetch(API_URL + path, { method, headers: { ...headers }, data });
    expect(r.ok(), `${path} ${await r.text()}`).toBe(true);
    return r.status() === 204 ? null : await r.json();
  };
  await send('PUT', '/business', owner, { name: BUSINESS, contactPhone: '021-5550103' });
  const { id } = await send('POST', '/business/claims', owner, {
    kind: 'new',
    proof: { kind: 'licence' },
    evidence: 'جواز کسب به نام خودم است.',
    fields: { categoryKey: 'repair', name: PLACE, ...at, openingHours: 'Sa-Th 08:00-20:00' },
  });
  const photo = await page.request.post(
    `${API_URL}/business/claims/${id}/photos?purpose=evidence`,
    { headers: owner, multipart: { file: { name: 'a.png', mimeType: 'image/png', buffer: PNG } } },
  );
  expect(photo.status()).toBe(201);

  await login(page, process.env.E2E_BUSINESS_EDITOR_PHONE!);
  const claim = page.getByTestId('claim').filter({ hasText: PLACE });
  await page.getByRole('link', { name: 'درخواست‌های مکان' }).click();
  await lastPage(page, '/claims', claim);
  await expect(claim).toContainText('جواز کسب به نام خودم است.');
  await expect(claim.getByTestId('proof')).toHaveText('مدرک: عکس پروانه‌ی کسب');
  await expect
    .poll(() =>
      claim.getByAltText('مدرک').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth),
    )
    .toBe(64);
  // the business first
  await claim.getByRole('button', { name: 'تأیید' }).click();
  await expect(claim.getByRole('alert')).toContainText('اول خود کسب‌وکار');
  await claim.getByRole('link', { name: 'در انتظار بررسی' }).click();
  const business = page.getByTestId('business').filter({ hasText: BUSINESS });
  await lastPage(page, '/businesses', business);
  await expect(business).toContainText('۰۲۱-۵۵۵۰۱۰۳');
  await business.getByRole('button', { name: 'رد' }).click();
  await expect(business.getByRole('alert')).toContainText('دلیل را بنویس');
  await business.getByRole('button', { name: 'تأیید' }).click();
  await expect(business).toHaveCount(0);

  await page.getByRole('link', { name: 'درخواست‌های مکان' }).click();
  await lastPage(page, '/claims', claim);
  await claim.getByRole('button', { name: 'تأیید' }).click();
  await expect(claim).toHaveCount(0);
  const mine = await send('GET', '/business', owner);
  const placeId = mine.business.places[0].id as string;

  // a rider's review, then the owner's answer
  const rider = await riderToken(page, process.env.E2E_OWNER_REVIEWER_PHONE!);
  const review = await send('PUT', `/places/${placeId}/review`, rider, {
    stars: 2,
    text: `دیر باز کردند ${run}`,
  });
  const other = await browser.newContext({ baseURL: new URL(page.url()).origin });
  const mod = await other.newPage();
  await login(mod, process.env.E2E_REPLIES_MOD_PHONE!);
  await expect(mod.getByTestId('whoami')).toBeVisible();
  await expect(mod.getByRole('link', { name: 'کسب‌وکارها' })).toHaveCount(0); // not theirs
  await mod.goto('/businesses');
  await expect(mod.getByText('فقط ویراستارها')).toBeVisible();
  await mod.goto('/moderation/reviews');
  const reviewCard = mod.getByTestId('queue-item').filter({ hasText: run });
  await lastPage(mod, '/moderation/reviews', reviewCard);
  await reviewCard.getByRole('button', { name: 'تأیید' }).click();
  await expect(reviewCard).toHaveCount(0);
  await send('PUT', `/business/places/${placeId}/reviews/${review.id}/reply`, owner, {
    text: `ببخشید، درستش کردیم ${run}`,
  });
  await mod.getByRole('link', { name: 'پاسخ صاحب مکان‌ها' }).click();
  const reply = mod.getByTestId('queue-item').filter({ hasText: `درستش کردیم ${run}` });
  await lastPage(mod, '/moderation/replies', reply);
  await expect(reply).toContainText(`۲ از ۵: دیر باز کردند ${run}`);
  await reply.getByRole('button', { name: 'تأیید' }).click();
  await expect(reply).toHaveCount(0);
  const shown = await send('GET', `/places/${placeId}/reviews`, {});
  expect(shown.items[0]).toMatchObject({ stars: 2, reply: { text: `ببخشید، درستش کردیم ${run}` } });

  // and closed again
  await page.goto('/businesses?state=approved');
  await lastPage(page, '/businesses', business);
  await business.getByLabel(`دلیل تعلیق: ${BUSINESS}`).fill('شکایت');
  await business.getByRole('button', { name: 'تعلیق' }).click();
  await expect(business).toHaveCount(0);
  const after = await send('GET', `/places/${placeId}/reviews`, {});
  expect(after.items[0].reply).toBeNull();
  await other.close();
});

/** queues are oldest first, and other runs leave things in them */
async function lastPage(page: Page, path: string, item: ReturnType<Page['locator']>) {
  // after a tap on a link the page before is still there, and has no «بعدی»
  await expect(page).toHaveURL(new RegExp(`${path}(\\?|$)`));
  for (;;) {
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    if (await item.count()) return;
    const next = page.getByRole('link', { name: 'بعدی' });
    if (!(await next.count())) break;
    const url = page.url();
    await next.click();
    await expect(page).not.toHaveURL(url);
  }
  await expect(item).toHaveCount(1);
}
