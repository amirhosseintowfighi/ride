import { tehranDay } from '@ride/shared';
import { expect, test } from '@playwright/test';
import { API_URL } from '../../playwright.e2e.config';
import { login, riderToken } from './support/login';

const run = Date.now().toString(36);
const PLACE = `قهوه‌خانه ${run}`;
const PACKAGE = `ده‌روزه ${run}`;

test('staff sell a package, review what was bought, pause it and end it', async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  const owner = await riderToken(page, process.env.E2E_SPONSOR_PHONE!);
  await login(page, process.env.E2E_CAMPAIGN_EDITOR_PHONE!);
  await expect(page.getByTestId('whoami')).toBeVisible();
  const cookie = (await page.context().cookies()).find((c) => c.name === 'ride_at')!;
  const staff = { authorization: `Bearer ${cookie.value}` };
  const send = async (method: string, path: string, headers: object, data?: object) => {
    const r = await page.request.fetch(API_URL + path, { method, headers: { ...headers }, data });
    expect(r.ok(), `${path} ${await r.text()}`).toBe(true);
    return r.status() === 204 ? null : await r.json();
  };

  // a package, with a mistake first
  await page.getByRole('link', { name: 'بسته‌ها و سقف‌ها' }).click();
  await expect(page.getByTestId('package').filter({ hasText: '۱٬۱۹۰٬۰۰۰' })).toContainText(
    '۹۰ روزه · ۹۰ روز · ۱٬۱۹۰٬۰۰۰ تومان (قیمت شروع)',
  );
  const fresh = page.getByTestId('new-package');
  await fresh.locator('summary').click();
  await fresh.getByLabel('نام بسته').fill(PACKAGE);
  await fresh.getByLabel('چند روز').fill('۱۰');
  await fresh.getByLabel('قیمت (تومان)').fill('گران');
  await fresh.getByRole('button', { name: 'ساختن بسته' }).click();
  await expect(fresh.getByRole('alert')).toContainText('قیمت به تومان');
  await expect(fresh.getByLabel('نام بسته')).toHaveValue(PACKAGE);
  await fresh.getByLabel('قیمت (تومان)').fill('۹۰۰٬۰۰۰');
  await fresh.getByRole('button', { name: 'ساختن بسته' }).click();
  const pack = page.getByTestId('package').filter({ hasText: PACKAGE });
  await expect(pack).toContainText('۱۰ روز · ۹۰۰٬۰۰۰ تومان');

  // the caps stay as they are, but are saved
  const caps = page.getByTestId('limits');
  const cap = caps.getByLabel('نشان در هر فهرست یا نمای نقشه (تا ۲۰)');
  const was = await cap.inputValue();
  await cap.fill('صد');
  await caps.getByRole('button', { name: 'ذخیره‌ی سقف‌ها' }).click();
  await expect(caps.getByRole('alert')).toContainText(
    '«نشان در هر فهرست یا نمای نقشه (تا ۲۰)» را درست پر کن',
  );
  await cap.fill(was);
  await caps.getByRole('button', { name: 'ذخیره‌ی سقف‌ها' }).click();
  await expect(caps.getByRole('alert')).toContainText('ذخیره شد');

  // what the owner does on the web (tested there)
  await send('PUT', '/business', owner, { name: `چایخانه ${run}`, contactPhone: '021-5550108' });
  const { business } = await send('GET', '/business', owner);
  await send('POST', `/admin/businesses/${business.id}/status`, staff, { status: 'approved' });
  const claim = await send('POST', '/business/claims', owner, {
    kind: 'new',
    proof: { kind: 'phone', number: '021-5550107' },
    fields: {
      categoryKey: 'restaurant',
      name: PLACE,
      lat: 32 + Math.random() / 10,
      lon: 57.5 + Math.random() / 10,
    },
  });
  const queue = await send('GET', `/admin/place-claims?id=${claim.id}`, staff);
  await send('POST', `/admin/place-claims/${claim.id}/decision`, staff, {
    decision: 'approved',
    version: queue.items[0].version,
  });
  const placeId = (await send('GET', '/business', owner)).business.places[0].id as string;
  const { packages } = await send('GET', '/business/campaigns', owner);
  const { id } = await send('POST', '/business/campaigns', owner, {
    placeId,
    packageId: packages.find((p: { name: string }) => p.name === PACKAGE).id,
    label: 'چای همیشه تازه',
    startsOn: tehranDay(Date.now()),
  });
  const payment = await send('POST', `/business/campaigns/${id}/pay`, owner);
  await send('POST', `/business/payments/${payment.id}/confirm`, owner, {
    result: { Status: 'OK' },
  });
  const live = async () =>
    (await send('GET', '/sponsored-places', owner)).some(
      (s: { placeId: string }) => s.placeId === placeId,
    );
  expect(await live()).toBe(false);

  await page.getByRole('link', { name: 'کمپین‌ها', exact: true }).click();
  await expect(page.getByTestId('revenue')).toContainText('پول واقعی نیست');
  const item = page.getByTestId('campaign').filter({ hasText: PLACE });
  await expect(item).toContainText('چای همیشه تازه');
  await expect(item).toContainText('۹۰۰٬۰۰۰ تومان، پرداخت آزمایشی');
  await item.getByRole('button', { name: 'رد' }).click();
  await expect(item.getByRole('alert')).toContainText('دلیل را بنویس');
  await item.getByRole('button', { name: 'تأیید' }).click();
  await expect(item).toHaveCount(0);
  expect(await live()).toBe(true);

  await page.getByRole('link', { name: 'فعال' }).click();
  await item.getByLabel(`دلیل توقف: ${PLACE}`).fill('تلفن جواب نمی‌دهد');
  await item.getByRole('button', { name: 'توقف' }).click();
  await expect(item).toHaveCount(0);
  expect(await live()).toBe(false);
  await page.getByRole('link', { name: 'متوقف' }).click();
  await expect(item).toContainText('دلیل: تلفن جواب نمی‌دهد');
  await item.getByRole('button', { name: 'ادامه' }).click();
  await expect(item).toHaveCount(0);
  expect(await live()).toBe(true);
  await page.getByRole('link', { name: 'فعال' }).click();
  await item.getByLabel(`دلیل پایان: ${PLACE}`).fill('پایان آزمایش');
  await item.getByRole('button', { name: 'پایان' }).click();
  await expect(item).toHaveCount(0);
  await page.getByRole('link', { name: 'تمام‌شده' }).click();
  await expect(item).toContainText('پایان آزمایش');

  // a second one is rejected: the money goes back without anybody doing anything
  const { id: second } = await send('POST', '/business/campaigns', owner, {
    placeId,
    packageId: packages.find((p: { name: string }) => p.name === PACKAGE).id,
    label: 'متن نادرست',
    startsOn: tehranDay(Date.now()),
  });
  const again = await send('POST', `/business/campaigns/${second}/pay`, owner);
  await send('POST', `/business/payments/${again.id}/confirm`, owner, { result: { Status: 'OK' } });
  await page.getByRole('link', { name: 'در انتظار بررسی' }).click();
  await item.getByLabel(`دلیل رد و برگشت پول: ${PLACE}`).fill('متن درست نیست');
  await item.getByRole('button', { name: 'رد و برگشت پول' }).click();
  await expect(item).toHaveCount(0);
  await expect(async () => {
    await page.goto('/campaigns?state=rejected');
    await expect(item).toContainText('پول برگشت داده شد', { timeout: 1000 });
  }).toPass({ timeout: 20_000 });

  // moderators have nothing to do with money
  const other = await browser.newContext({ baseURL: new URL(page.url()).origin });
  const mod = await other.newPage();
  await login(mod, process.env.E2E_CAMPAIGN_MOD_PHONE!);
  await expect(mod.getByTestId('whoami')).toBeVisible();
  await expect(mod.getByRole('link', { name: 'کمپین‌ها', exact: true })).toHaveCount(0);
  for (const [path, text] of [
    ['/campaigns', 'فقط ویراستارها کمپین‌ها'],
    ['/sponsorship', 'فقط ویراستارها این صفحه'],
  ] as const) {
    await mod.goto(path);
    await expect(mod.getByText(text)).toBeVisible();
  }
  await other.close();

  // off the shelf again
  await page.getByRole('link', { name: 'بسته‌ها و سقف‌ها' }).click();
  await pack.locator('summary').click();
  await pack.getByLabel('فروخته می‌شود').uncheck();
  await pack.getByRole('button', { name: 'ذخیره' }).click();
  await expect(pack).toContainText('فروخته نمی‌شود');
  await send('DELETE', `/admin/places/${placeId}`, staff);
});
