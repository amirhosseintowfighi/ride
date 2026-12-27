import type { AdminReply, AdminReview, MyBusiness } from '@ride/shared';
import { expect, request, test, type APIRequestContext } from '@playwright/test';
import { API_URL } from '../../playwright.config';
import { logIn, newPhone, ok, PNG, signIn, watch } from './helpers';

const run = Date.now().toString(36);

async function approveReview(staff: APIRequestContext, id: string) {
  for (let n = 1; ; n++) {
    const { items } = await ok<{ items: AdminReview[] }>(
      await staff.get(`/admin/reviews?page=${n}`),
    );
    expect(items.length, 'the review is in the queue').toBeGreaterThan(0);
    const version = items.find((r) => r.id === id)?.version;
    if (!version) continue;
    const data = { decision: 'approved', version };
    await ok(await staff.post(`/admin/reviews/places/${id}/moderation`, { data }));
    return;
  }
}

test('an owner registers, adds a place, answers a review and changes the hours', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const bad = watch(page);
  const phone = newPhone();
  const NAME = `تعمیرگاه ${run}`;
  await page.goto('/');
  await page.getByRole('link', { name: 'کسب‌وکارت را ثبت کن' }).click();
  await logIn(page, phone);
  await expect(page).toHaveURL(/3201\/business$/);
  await page.getByLabel('نام کسب‌وکار').fill(`موتورسازی ${run}`);
  await page.getByLabel(/شماره‌ی تماس/).fill('۱۲');
  await page.getByRole('button', { name: 'ثبت کسب‌وکار' }).click();
  await expect(page.locator('p[role=alert]')).toHaveText('شماره‌ی تماس درست نیست.');
  await expect(page.getByLabel('نام کسب‌وکار')).toHaveValue(`موتورسازی ${run}`); // still there
  await page.getByLabel(/شماره‌ی تماس/).fill('۰۲۱-۵۵۵۰۱۰۴');
  await page.getByRole('button', { name: 'ثبت کسب‌وکار' }).click();
  await expect(page.getByTestId('business-status')).toHaveText('در انتظار بررسی');

  // a new place, with the point set on the map
  await page.getByRole('link', { name: 'اضافه کردن مکان تازه' }).click();
  await page.getByLabel('نام مکان', { exact: true }).fill(NAME);
  await page.getByLabel('نوع مکان').selectOption('repair');
  await page.getByRole('radio', { name: /پروانه‌ی کسب/ }).check();
  await page.getByLabel('توضیح (اختیاری)').fill('به نام خودم است.');
  await page.getByLabel('ساعت کار').selectOption('some');
  await page.getByRole('button', { name: 'فرستادن درخواست' }).click();
  await expect(page.locator('p[role=alert]')).toContainText('جای مکان را روی نقشه بزن');
  await page.getByLabel('شهر یا روستا').fill('ماسوله');
  await page.getByTestId('found').getByRole('button').first().click();
  const map = page.getByTestId('point-map');
  await expect(map).toHaveAttribute('data-ready', 'true');
  const lat = page.locator('input[name=lat]');
  const before = await lat.inputValue();
  await map.click({ position: { x: 60, y: 60 } });
  await expect(lat).not.toHaveValue(before);
  await page.getByRole('button', { name: 'فرستادن درخواست' }).click();
  await expect(page.locator('p[role=alert]')).toContainText('هر دو ساعت');
  await page.getByLabel('از ساعت').fill('08:00');
  await page.getByLabel('تا ساعت').fill('20:00');
  await page.getByLabel('نشانی').fill('نشانی آزمایشی');
  await page.getByRole('button', { name: 'فرستادن درخواست' }).click();

  await expect(page).toHaveURL(/\/business\/claims\/[0-9a-f-]{36}$/);
  await expect(page.getByText('شنبه تا پنجشنبه: ۰۸:۰۰ تا ۲۰:۰۰')).toBeVisible();
  await expect(page.getByText('هنوز عکس پروانه‌ی کسب را نفرستاده‌ای')).toBeVisible();
  await page.getByLabel('فایل عکس').setInputFiles({
    name: 'licence.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  await page.getByRole('button', { name: 'اضافه کردن عکس' }).click();
  await expect(page.getByTestId('photo-count')).toContainText('۱ عکس مدرک');
  await expect(page.getByText('هنوز عکس پروانه‌ی کسب')).toHaveCount(0);
  const claimId = page.url().split('/').at(-1)!;

  // what staff do in their panel (tested there)
  const boss = await signIn(process.env.E2E_BOSS_PHONE!);
  const approve = async (id: string) => {
    const { items } = await ok<{ items: { version: string; business: { id: string } }[] }>(
      await boss.get(`/admin/place-claims?id=${id}`),
    );
    await boss.post(`/admin/businesses/${items[0]!.business.id}/status`, {
      data: { status: 'approved' },
    });
    await ok(
      await boss.post(`/admin/place-claims/${id}/decision`, {
        data: { decision: 'approved', version: items[0]!.version },
      }),
    );
  };
  await approve(claimId);
  await page.goto('/business');
  await expect(page.getByTestId('business-status')).toHaveText('تأییدشده');
  await expect(page.getByTestId('claim')).toContainText('تأییدشده');
  await page.getByRole('link', { name: `${NAME} تعمیرگاه` }).click();
  await expect(page).toHaveURL(/\/business\/places\//);
  const placeId = page.url().split('/').at(-1)!;

  // a rider's review
  const rider = await signIn(newPhone());
  const review = await ok<{ id: string }>(
    await rider.put(`/places/${placeId}/review`, { data: { stars: 2, text: 'دیر باز کردند' } }),
  );
  await expect(page.getByText('هنوز نظری نیست.')).toBeVisible();
  await approveReview(boss, review.id);
  await page.reload();
  const card = page.getByTestId('my-review');
  await expect(card).toContainText('دیر باز کردند');
  await card.getByLabel('پاسخ تو').fill('از این به بعد سر وقت باز می‌کنیم.');
  await card.getByRole('button', { name: 'فرستادن پاسخ' }).click();
  await expect(card.getByTestId('reply-state')).toContainText('منتظر بررسی');
  const { items } = await ok<{ items: AdminReply[] }>(
    await boss.get(`/admin/review-replies?placeId=${placeId}`),
  );
  await ok(
    await boss.post(`/admin/review-replies/${items[0]!.id}/moderation`, {
      data: { decision: 'approved', version: items[0]!.version },
    }),
  );
  await page.goto(`/places/${placeId}`);
  await expect(page.getByTestId('review')).toContainText('دیر باز کردند');
  await expect(page.getByTestId('reply')).toContainText('پاسخ صاحب مکان');
  await expect(page.getByTestId('reply')).toContainText('سر وقت باز می‌کنیم');
  expect(await page.content()).not.toContain('OpenStreetMap آمده'); // it is from the owner

  // new hours: also a request
  await page.goto(`/business/places/${placeId}`);
  await expect(page.getByLabel('از ساعت')).toHaveValue('08:00');
  await page.getByLabel('ساعت کار').selectOption('always');
  await page.getByRole('button', { name: 'فرستادن تغییر برای بررسی' }).click();
  await expect(page).toHaveURL(/\/business\/claims\//);
  await expect(page.getByTestId('claim-status')).toHaveText('تغییر مشخصات، در انتظار بررسی');
  await page.getByRole('button', { name: 'پس گرفتن درخواست' }).click();
  await expect(page).toHaveURL(/3201\/business$/);
  await expect(page.getByTestId('claim')).toHaveCount(1);

  await expect(page.getByTestId('ad')).toHaveCount(0);
  expect(bad).toEqual([]);
  await boss.dispose();
  await rider.dispose();
});

test('an existing place is claimed from its own page', async ({ page }) => {
  await page.goto('/account/login?next=/business');
  await logIn(page, newPhone());
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('ثبت کسب‌وکار');
  const token = (await page.context().cookies()).find((c) => c.name === 'web_at')!.value;
  const api = await request.newContext({
    baseURL: API_URL,
    extraHTTPHeaders: { authorization: `Bearer ${token}` },
  });
  await ok(await api.put('/business', { data: { name: `ب ${run}`, contactPhone: '021-5550105' } }));
  const openClaim = async () =>
    (await ok<MyBusiness>(await api.get('/business'))).business!.claims[0]!.id;
  const { hits } = await ok<{ hits: { kind: string; id: string; name: string }[] }>(
    await api.get(`/search?q=${encodeURIComponent('پمپ')}`),
  );
  const place = hits.find((h) => h.kind === 'place')!;
  await page.goto(`/places/${place.id}`);
  await page.getByRole('link', { name: 'مدیریتش را بگیر' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`مدیریت ${place.name}`);
  const ask = async () => {
    await page.getByRole('radio', { name: /شماره‌ی تلفن مکان/ }).check();
    await page.getByLabel('شماره‌ی تلفن برای بررسی').fill('۰۲۱-۵۵۵۰۱۰۵');
    await page.getByRole('button', { name: 'فرستادن درخواست' }).click();
  };
  await ask();
  await expect(page.getByTestId('claim-status')).toHaveText('مدیریت یک مکان، در انتظار بررسی');
  // twice is once
  await page.goto(`/business/claim?place=${place.id}`);
  await ask();
  await expect(page.locator('p[role=alert]')).toHaveText('برای این مکان یک درخواست باز داری.');

  // somebody else wants it too: that is a dispute, and says so
  const other = await signIn(newPhone());
  await ok(
    await other.put('/business', { data: { name: `پ ${run}`, contactPhone: '021-5550109' } }),
  );
  await ok(await api.delete(`/business/claims/${await openClaim()}`));
  await ok(
    await other.post('/business/claims', {
      data: { kind: 'existing', placeId: place.id, proof: { kind: 'sign' } },
    }),
  );
  await ask();
  await expect(page.locator('p[role=alert]')).toContainText('اعتراض بفرست');
  await expect(page.getByLabel('شماره‌ی تلفن برای بررسی')).toHaveValue('۰۲۱-۵۵۵۰۱۰۵');
  await page.getByRole('button', { name: 'فرستادن اعتراض' }).click();
  await expect(page.getByTestId('claim-status')).toHaveText('اعتراض، در انتظار بررسی');
  const theirs = (await ok<MyBusiness>(await other.get('/business'))).business!;
  await ok(await other.delete(`/business/claims/${theirs.claims[0]!.id}`));
  await other.dispose();
  await ok(await api.delete(`/business/claims/${await openClaim()}`));
  await api.dispose();
});
