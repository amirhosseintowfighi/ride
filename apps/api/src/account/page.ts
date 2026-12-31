import { OTP_LENGTH, t } from '@ride/shared';
import { pageCss } from '../web/page';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const app = t('app.name');

const layout = (body: string) => `<!doctype html>
<html lang="fa" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>حذف حساب ${app}</title>
<style>
${pageCss}
label{display:block;margin:1rem 0 .25rem}
input{font:inherit;font-size:1.25rem;width:100%;box-sizing:border-box;min-height:56px;padding:8px 16px;border:1px solid var(--line);border-radius:12px;background:var(--surface);color:var(--ink);direction:ltr;text-align:right}
button{font:inherit;font-weight:700;width:100%;min-height:56px;margin-top:1rem;border:0;border-radius:12px;background:var(--danger);color:var(--on-danger)}
.error{color:var(--danger);font-weight:700}
</style></head><body>
<h1>حذف حساب ${app}</h1>
${body}
</body></html>`;

const alert = (error?: string) => (error ? `<p class="error" role="alert">${esc(error)}</p>` : '');

const ABOUT = `
<h2>چه چیزی پاک می‌شود؟</h2>
<p>شماره، نام، وزن و همراه‌های اضطراری؛ موتورها و سوخت‌گیری‌ها؛ سفرهای ذخیره‌شده و پیوندهای هم‌رسانی؛ نظرها، عکس‌ها، خطرها و صداها؛ و آمار استفاده. این کار برگشت ندارد.</p>
<h2>چه چیزی می‌ماند؟</h2>
<ul>
<li>در سابقه‌ی کارهای مدیران فقط می‌ماند که حسابی پاک شده و چه تصمیمی گرفته شده بود؛ بدون نام، شماره، متن و موقعیت.</li>
<li>مسیرهایی که تازه ساخته‌اید، در حافظه‌ی موقت تا یک روز.</li>
<li>اگر حساب مسدود یا معلق باشد، شماره و دلیل مسدود شدن.</li>
<li>سفرهای ثبت‌شده فقط روی گوشی شماست. اگر از این صفحه حساب را پاک می‌کنید، برنامه را هم از گوشی پاک کنید.</li>
</ul>`;

export const phonePage = (error?: string) =>
  layout(`${alert(error)}
<p>در برنامه هم می‌شود: پروفایل، بعد «حذف حساب». اینجا با شماره‌ی موبایل و کد پیامکی پاک می‌شود.</p>
<form method="post" action="/account/delete/code">
<label for="phone">شماره موبایل حساب</label>
<input id="phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" required>
<button>فرستادن کد</button>
</form>${ABOUT}`);

/** `phone` has been checked: it is a number, not text of a visitor */
export const codePage = (phone: string, error?: string) =>
  layout(`${alert(error)}
<p>کدی را که به این شماره پیامک شد وارد کنید. با زدن دکمه، حساب برای همیشه پاک می‌شود.</p>
<form method="post" action="/account/delete">
<input type="hidden" name="phone" value="${esc(phone)}">
<label for="code">کد پیامکی</label>
<input id="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="${OTP_LENGTH}" required>
<button>حذف همیشگی حساب</button>
</form>
<p><a href="/account/delete">شماره‌ی دیگر یا کد تازه</a></p>`);

const RESULT = {
  deleted:
    'حساب پاک شد. عکس‌ها و صداها تا چند دقیقه‌ی دیگر پاک می‌شوند. برنامه را هم از گوشی پاک کنید.',
  blocked: 'اطلاعات حساب پاک شد. چون این حساب مسدود بود، فقط شماره و دلیل مسدود شدن می‌ماند.',
  none: 'حسابی با این شماره نیست.',
};
export const donePage = (result: keyof typeof RESULT) =>
  layout(`<p role="status">${RESULT[result]}</p>`);
