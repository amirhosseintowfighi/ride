import { toPersianDigits } from '@ride/shared';
import { expect, test, type Page } from '@playwright/test';
import { API_URL } from '../../playwright.e2e.config';

const e164 = (local: string) => `+98${local.slice(1)}`;

async function login(page: Page, phone: string) {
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

test('editor creates, edits and deletes a catalog model', async ({ page }) => {
  await login(page, process.env.E2E_EDITOR_PHONE!);
  await expect(page.getByTestId('whoami')).toContainText('ویراستار');

  await page.getByRole('link', { name: 'کاتالوگ موتورسیکلت' }).click();
  await page.getByRole('link', { name: 'افزودن مدل' }).click();

  const name = `E2E ${Date.now()}`;
  await page.getByLabel('سازنده', { exact: true }).fill('E2EMake');
  await page.getByLabel('مدل', { exact: true }).fill(name);
  await page.getByLabel('از سال (میلادی)').fill('۲۰۲۴'); // Persian digits are normalised server-side
  await page.getByLabel('حجم باک (لیتر)').fill('17.5');
  await page.getByLabel('وزن موتور (کیلوگرم)').fill('190');
  await page.getByLabel('CdA با سوار (متر مربع)').fill('0.6');
  await page.getByLabel('ضریب مقاومت غلتشی — آسفالت').fill('0.02');
  await page.getByLabel('ضریب مقاومت غلتشی — خاکی').fill('0.045');
  await page.getByLabel('بازده مؤثر موتور').fill('0.23');
  await page.getByLabel('بازده انتقال قدرت').fill('0.9');
  await page.getByRole('button', { name: 'افزودن مدل' }).click();

  await expect(page).toHaveURL(/\/catalog$/);
  const row = page.getByRole('row', { name: new RegExp(name) });
  await expect(row).toContainText('۱۷٫۵ لیتر');

  await row.getByRole('link').click();
  await page.getByLabel('حجم باک (لیتر)').fill('18');
  await page.getByRole('button', { name: 'ذخیره‌ی تغییرات' }).click();
  await expect(page.getByRole('row', { name: new RegExp(name) })).toContainText('۱۸٫۰ لیتر');

  await page
    .getByRole('row', { name: new RegExp(name) })
    .getByRole('link')
    .click();
  await page.getByRole('button', { name: 'حذف مدل' }).click();
  await expect(page).toHaveURL(/\/catalog$/);
  await expect(page.getByRole('row', { name: new RegExp(name) })).toHaveCount(0);
});

test('editor sees a clear validation error for an out-of-range value', async ({ page }) => {
  await login(page, process.env.E2E_EDITOR2_PHONE!);
  await expect(page.getByTestId('whoami')).toBeVisible();
  await page.goto('/catalog/new');
  await page.getByLabel('سازنده', { exact: true }).fill('E2EMake');
  await page.getByLabel('مدل', { exact: true }).fill(`Bad ${Date.now()}`);
  await page.getByLabel('از سال (میلادی)').fill('2024');
  await page.getByLabel('حجم باک (لیتر)').fill('500');
  for (const l of [
    'وزن موتور (کیلوگرم)',
    'CdA با سوار (متر مربع)',
    'ضریب مقاومت غلتشی — آسفالت',
    'ضریب مقاومت غلتشی — خاکی',
    'بازده مؤثر موتور',
    'بازده انتقال قدرت',
  ]) {
    await page.getByLabel(l).fill('0.5');
  }
  await page.getByRole('button', { name: 'افزودن مدل' }).click();
  await expect(page.locator('main').getByRole('alert')).toContainText('چند فیلد نامعتبر است');
  await expect(page.getByText('مقدار نامعتبر').first()).toBeVisible();
});

test('moderator can read the catalog but not change it', async ({ page }) => {
  await login(page, process.env.E2E_MODERATOR_PHONE!);
  await expect(page.getByTestId('whoami')).toContainText('ناظر');
  await page.getByRole('link', { name: 'کاتالوگ موتورسیکلت' }).click();
  await expect(page.getByRole('heading', { name: 'کاتالوگ موتورسیکلت' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'افزودن مدل' })).toHaveCount(0);
  await page.goto('/catalog/new');
  await expect(page).toHaveURL(/\/catalog$/);
});

test('a rider cannot sign in to the admin panel', async ({ page }) => {
  await login(page, process.env.E2E_RIDER_PHONE!);
  await expect(page.locator('main').getByRole('alert')).toContainText('دسترسی به پنل مدیریت ندارد');
  await page.goto('/catalog');
  await expect(page).toHaveURL(/\/login$/);
});

test('logout ends the session', async ({ page }) => {
  await login(page, process.env.E2E_EDITOR3_PHONE!);
  await expect(page.getByTestId('whoami')).toBeVisible();
  await page.getByRole('button', { name: 'خروج' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/catalog');
  await expect(page).toHaveURL(/\/login$/);
});
