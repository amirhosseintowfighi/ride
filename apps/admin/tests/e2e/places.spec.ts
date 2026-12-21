import { expect, test, type Page } from '@playwright/test';
import { API_URL } from '../../playwright.e2e.config';
import { login } from './support/login';

// 64×64 solid PNG generated for the test (not a real place photo)
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAT0lEQVR42u3PQQkAAAgEsItjRCMaywi+hcEKLNP1WgQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQELgsA5oFL7wUmagAAAABJRU5ErkJggg==',
  'base64',
);

async function createPlace(page: Page, name: string) {
  await page.goto('/places/new');
  await page.getByLabel('نام', { exact: true }).fill(name);
  await page.getByLabel('دسته').selectOption({ label: 'پمپ‌بنزین' });
  // Persian digits and decimal separator, as editors type them
  await page.getByLabel('عرض جغرافیایی (lat)').fill('۳۷٫۱۵۳');
  await page.getByLabel('طول جغرافیایی (lon)').fill('48.987');
  await page.getByLabel('بنزین سوپر').check();
  await page.getByRole('button', { name: 'افزودن مکان' }).click();
  await expect(page).toHaveURL(/\/places\/[0-9a-f-]{36}\?created=1$/);
  return page.url().match(/places\/([0-9a-f-]{36})/)![1]!;
}

test.describe.serial('places, photos and moderation', () => {
  const name = `جایگاه آزمون E2E ${Date.now()}`;
  let placeId = '';

  test('editor creates a place, edits it and uploads a photo', async ({ page }) => {
    await login(page, process.env.E2E_PLACES_EDITOR_PHONE!);
    await expect(page.getByTestId('whoami')).toContainText('ویراستار');
    placeId = await createPlace(page, name);

    await expect(page.getByLabel('بنزین سوپر')).toBeChecked();
    await page.getByLabel('تلفن').fill('۰۱۳۴۴۷۵۷۰۰۰');
    await page.getByLabel('اطلاعات را بررسی کرده‌ایم (تأییدشده)').check();
    await page.getByRole('button', { name: 'ذخیره‌ی تغییرات' }).click();
    await expect(page.getByText('ذخیره شد.')).toBeVisible();

    await page.getByLabel('فایل عکس').setInputFiles({
      name: 'pump.png',
      mimeType: 'image/png',
      buffer: PNG,
    });
    await page.getByLabel('توضیح عکس').fill('ورودی جایگاه');
    await page.getByRole('button', { name: 'بارگذاری عکس' }).click();
    await expect(page.getByText('در صف بررسی است')).toBeVisible();
    await expect(page.getByTestId('photo')).toContainText('در انتظار بررسی');

    await page.goto(`/places?q=${encodeURIComponent('آزمون E2E')}`);
    const row = page.getByRole('row', { name: new RegExp(name) });
    await expect(row).toContainText('تأییدشده');
    await expect(row).toContainText('ادمین');

    // riders don't see the pending photo
    const pub = await (await page.request.get(`${API_URL}/places/${placeId}`)).json();
    expect(pub.photos).toEqual([]);
    expect(pub.phone).toBe('01344757000');
  });

  test('a moderator must give a reason to reject, then approves the photo', async ({ page }) => {
    await login(page, process.env.E2E_PLACES_MOD_PHONE!);
    await expect(page.getByTestId('whoami')).toContainText('ناظر');
    await page.getByRole('link', { name: 'بررسی عکس‌ها' }).click();
    const item = page.getByTestId('queue-item').filter({ hasText: name });
    await expect(item).toHaveCount(1);

    await item.getByRole('button', { name: 'رد', exact: true }).click();
    await expect(item.getByRole('alert')).toContainText('دلیل را بنویس');

    await item.getByRole('button', { name: 'تأیید' }).click();
    await expect(page.getByTestId('queue-item').filter({ hasText: name })).toHaveCount(0);

    // now public; the thumbnail job runs in the API worker shortly after upload
    await expect
      .poll(
        async () => {
          const p = await (await page.request.get(`${API_URL}/places/${placeId}`)).json();
          return p.photos[0]?.thumbUrl ?? null;
        },
        { timeout: 20_000 },
      )
      .toMatch(/^\/media\/photos\/[0-9a-f-]{36}\/thumb$/);
    // the moderator cannot edit places
    await page.goto(`/places/${placeId}`);
    await expect(page.getByText('نقش شما فقط خواندن است.')).toBeVisible();
  });

  test('editor deletes the place', async ({ page }) => {
    await login(page, process.env.E2E_PLACES_EDITOR3_PHONE!);
    await expect(page.getByTestId('whoami')).toBeVisible();
    await page.goto(`/places/${placeId}`);
    await page.getByRole('button', { name: 'حذف مکان' }).click();
    await expect(page).toHaveURL(/\/places$/);
    expect((await page.request.get(`${API_URL}/places/${placeId}`)).status()).toBe(404);
  });
});

test('premium needs a tested note; categories can be added and removed', async ({ page }) => {
  await login(page, process.env.E2E_PLACES_EDITOR2_PHONE!);
  await expect(page.getByTestId('whoami')).toBeVisible();
  const id = await createPlace(page, `ویژه‌ی E2E ${Date.now()}`);

  await page.getByLabel('پیشنهاد ویژه‌ی رکاب').check();
  await page.getByRole('button', { name: 'ذخیره‌ی تغییرات' }).click();
  await expect(page.getByText('یادداشت تجربه‌ی خودمان لازم است')).toBeVisible();
  // a rejected save keeps what the editor entered (React resets uncontrolled forms after actions)
  await expect(page.getByLabel('پیشنهاد ویژه‌ی رکاب')).toBeChecked();
  await expect(page.getByLabel('بنزین سوپر')).toBeChecked();

  await page.getByLabel(/یادداشت تجربه‌ی خودمان/).fill('خودمان سوخت زدیم؛ سرویس بهداشتی تمیز');
  await page.getByRole('button', { name: 'ذخیره‌ی تغییرات' }).click();
  await expect(page.getByText('ذخیره شد.')).toBeVisible();
  // the tested note is internal
  const pub = await (await page.request.get(`${API_URL}/places/${id}`)).json();
  expect(pub.premium).toBe(true);
  expect(JSON.stringify(pub)).not.toContain('سوخت زدیم');
  await page.getByRole('button', { name: 'حذف مکان' }).click();
  await expect(page).toHaveURL(/\/places$/);

  const key = `e2e_${Date.now().toString(36)}`;
  await page.getByRole('link', { name: 'دسته‌ها' }).click();
  await page.getByLabel('کلید (انگلیسی)').fill(key);
  await page.getByLabel('نام دسته', { exact: true }).fill('دسته‌ی آزمون');
  await page.getByLabel('آیکن').fill('flag');
  await page.getByRole('button', { name: 'افزودن دسته' }).click();
  const row = page.getByTestId(`category-${key}`);
  await expect(row).toBeVisible();
  // a category in use cannot be deleted
  await page.getByTestId('category-fuel').getByRole('button', { name: 'حذف' }).click();
  await expect(page.getByTestId('category-fuel').getByRole('alert')).toContainText('حذف‌شدنی نیست');
  await row.getByRole('button', { name: 'حذف' }).click();
  await expect(row).toHaveCount(0);
});
