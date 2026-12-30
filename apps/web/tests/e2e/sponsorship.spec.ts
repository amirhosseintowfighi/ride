import {
  formatJalaliDate,
  jalaliYearLater,
  tehranDay,
  type AdminCampaign,
  type MyBusiness,
} from '@ride/shared';
import { expect, request, test, type APIRequestContext } from '@playwright/test';
import { API_URL } from '../../playwright.config';
import { logIn, newPhone, ok, asStaff, watch } from './helpers';

const run = Date.now().toString(36);
const NAME = `کافه ${run}`;
const PACKAGE = `هفتگی ${run}`;
let boss: APIRequestContext;
const made = { place: '', package: '', campaign: '' };
const pack = { name: PACKAGE, days: 7, priceToman: 450_000, active: true };

test.beforeAll(async () => {
  boss = await asStaff('BOSS2');
  made.package = (
    await ok<{ id: string }>(await boss.post('/admin/sponsorship/packages', { data: pack }))
  ).id;
});
test.afterAll(async () => {
  if (made.campaign)
    await boss.post(`/admin/campaigns/${made.campaign}/action`, {
      data: { action: 'stop', reason: 'پایان آزمایش' },
    });
  await boss.put(`/admin/sponsorship/packages/${made.package}`, {
    data: { ...pack, active: false },
  });
  if (made.place) await boss.delete(`/admin/places/${made.place}`);
  await boss.dispose();
});

test('an owner buys the mark, sees it live and gets the numbers', async ({ page, browser }) => {
  test.setTimeout(90_000);
  const bad = watch(page);
  await page.goto('/account/login?next=/business');
  await logIn(page, newPhone());
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('ثبت کسب‌وکار');
  const token = (await page.context().cookies()).find((c) => c.name === 'web_at')!.value;
  const api = await request.newContext({
    baseURL: API_URL,
    extraHTTPHeaders: { authorization: `Bearer ${token}` },
  });
  await ok(await api.put('/business', { data: { name: `ب ${run}`, contactPhone: '021-5550106' } }));
  const { business } = await ok<MyBusiness>(await api.get('/business'));
  await ok(
    await boss.post(`/admin/businesses/${business!.id}/status`, { data: { status: 'approved' } }),
  );
  await ok(
    await api.post('/business/claims', {
      data: {
        kind: 'new',
        proof: { kind: 'phone', number: '021-5550107' },
        fields: {
          categoryKey: 'restaurant',
          name: NAME,
          lat: 32.2 + Math.random() / 10,
          lon: 56.2 + Math.random() / 10,
          address: null,
          phone: '021-5550107',
          openingHours: null,
        },
      },
    }),
  );
  const claim = (await ok<MyBusiness>(await api.get('/business'))).business!.claims[0]!;
  const { items: queue } = await ok<{ items: { version: string }[] }>(
    await boss.get(`/admin/place-claims?id=${claim.id}`),
  );
  await ok(
    await boss.post(`/admin/place-claims/${claim.id}/decision`, {
      data: { decision: 'approved', version: queue[0]!.version },
    }),
  );
  made.place = (await ok<MyBusiness>(await api.get('/business'))).business!.places[0]!.id;
  await api.dispose();

  await page.goto('/business');
  await page.getByRole('link', { name: 'نشان سپانسری و کمپین‌ها' }).click();
  await page.getByRole('link', { name: 'خرید نشان' }).click();
  await page.getByRole('radio', { name: new RegExp(PACKAGE) }).check();
  await page.getByLabel('متن کنار نشان').fill('چای همیشه تازه');
  await expect(page.getByTestId('sponsored-mark')).toContainText('چای همیشه تازه');
  await page.getByRole('button', { name: 'ادامه' }).click();
  const status = page.getByTestId('campaign-status');
  await expect(status).toHaveText('پیش‌نویس');
  await expect(page.getByText('۴۵۰٬۰۰۰ تومان')).toBeVisible();
  const campaign = page.url().split('/').at(-1)!;

  // broken off, then paid
  await page.getByRole('button', { name: 'رفتن به پرداخت' }).click();
  await expect(page.getByText('هیچ پولی جابه‌جا نمی‌شود')).toBeVisible();
  await page.getByRole('button', { name: 'انصراف' }).click();
  await expect(status).toHaveText('پیش‌نویس');
  await expect(page.getByText('پرداخت انجام نشد')).toBeVisible();
  await page.getByRole('link', { name: 'شرایط خرید', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('شرایط خرید نشان سپانسری');
  await page.goBack();
  await page.getByRole('button', { name: 'رفتن به پرداخت' }).click();
  await page.getByRole('button', { name: 'فرض کن پرداخت شد' }).click();
  await expect(status).toHaveText('در انتظار بررسی');
  await expect(page.getByText('پولی جابه‌جا نشده')).toBeVisible();
  await expect(page.getByRole('button', { name: 'رفتن به پرداخت' })).toHaveCount(0);

  // staff say yes in their panel (tested there)
  await ok(await boss.post(`/admin/campaigns/${campaign}/action`, { data: { action: 'approve' } }));
  made.campaign = campaign;
  const visitor = await (await browser.newContext()).newPage();
  const count = (path: string) =>
    visitor.waitForResponse((r) => r.url().endsWith(path) && r.request().method() === 'POST');
  const viewed = count('/api/sponsored');
  await visitor.goto(`/search?q=${encodeURIComponent(NAME)}`);
  await expect(visitor.getByTestId('sponsored-mark')).toContainText('چای همیشه تازه');
  expect((await viewed).status()).toBe(204);
  const opened = count('/api/sponsored');
  await visitor.goto(`/places/${made.place}`);
  await expect(visitor.getByTestId('sponsored-mark')).toContainText('سپانسری');
  expect((await opened).status()).toBe(204);
  const called = count(`/api/places/${made.place}/events`);
  await visitor.getByRole('link', { name: '۰۲۱-۵۵۵۰۱۰۷' }).click();
  expect((await called).status()).toBe(204);

  await page.reload();
  await expect(status).toHaveText('فعال');
  await expect(page.getByTestId('campaign-stats')).toContainText('دیده‌شدن با نشان۱');
  await expect(page.getByTestId('campaign-stats')).toContainText('زدن تماس۱');
  await page.getByRole('link', { name: 'آمار روزانه‌ی مکان' }).click();
  await page.getByTestId('stats').getByText('روزبه‌روز').click();
  await expect(page.getByTestId('stats').getByRole('row')).toHaveCount(2);

  // the owner pauses and goes on
  await page.goto(`/business/sponsorship/${campaign}`);
  await page.getByRole('button', { name: 'توقف موقت' }).click();
  await expect(status).toHaveText('متوقف');
  await page.getByRole('button', { name: 'ادامه دادن' }).click();
  await expect(status).toHaveText('فعال');

  // what staff stop is gone, with the reason
  await ok(
    await boss.post(`/admin/campaigns/${campaign}/action`, {
      data: { action: 'pause', reason: 'تلفن جواب نمی‌دهد' },
    }),
  );
  await page.goto(`/business/sponsorship/${campaign}`);
  await expect(status).toHaveText('متوقف');
  await expect(page.getByText('دلیل: تلفن جواب نمی‌دهد')).toBeVisible();
  await expect(page.getByTestId('owner-buttons')).toHaveCount(0);
  await visitor.goto(`/search?q=${encodeURIComponent(NAME)}`);
  await expect(visitor.getByTestId('hit')).toHaveCount(1);
  await expect(visitor.getByTestId('sponsored-mark')).toHaveCount(0);
  const { items } = await ok<{ items: AdminCampaign[] }>(
    await boss.get(`/admin/campaigns?id=${campaign}`),
  );
  expect(items[0]).toMatchObject({ views: 1, clicks: 1 });

  // it goes on, the owner ends it and uses the days for another one
  await ok(await boss.post(`/admin/campaigns/${campaign}/action`, { data: { action: 'resume' } }));
  await page.reload();
  await page.getByText('پایان دادن به کمپین').click();
  await expect(page.getByText('پول برنمی‌گردد')).toBeVisible();
  await page.getByRole('button', { name: 'پایان بده' }).click();
  await expect(status).toHaveText('تمام‌شده');
  const lastDay = formatJalaliDate(new Date(jalaliYearLater(tehranDay(Date.now()))));
  await expect(page.getByTestId('credit')).toContainText('۶ روز از این کمپین مانده');
  await expect(page.getByTestId('credit')).toContainText(`تا ${lastDay}`);
  await page.getByRole('link', { name: 'استفاده از روزهای مانده' }).click();
  await page.getByLabel('متن کنار نشان').fill('کیک تازه');
  await page.getByRole('button', { name: 'فرستادن برای بررسی' }).click();
  await expect(status).toHaveText('در انتظار بررسی');
  await expect(page.getByText('از روزهای مانده')).toBeVisible();
  made.campaign = page.url().split('/').at(-1)!;
  await ok(
    await boss.post(`/admin/campaigns/${made.campaign}/action`, {
      data: { action: 'reject', reason: 'پایان آزمایش' },
    }),
  );
  made.campaign = '';
  await page.goto(`/business/sponsorship/${campaign}`);
  await expect(page.getByTestId('credit')).toBeVisible();
  await expect(page.getByTestId('ad')).toHaveCount(0);
  expect(bad).toEqual([]);
});
