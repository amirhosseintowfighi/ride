import { formatNumberFa, PLACEMENTS_FA, type AdminSponsorship, type Me } from '@ride/shared';
import { apiForRender, canWriteAds } from '@/lib/session';
import { LimitsForm, PackageForm } from './Forms';

const box = 'rounded-md border border-zinc-200 bg-white p-3 text-sm';

export default async function SponsorshipPage() {
  if (!canWriteAds(await apiForRender<Me>('/me', '/sponsorship')))
    return <p>فقط ویراستارها این صفحه را می‌بینند.</p>;
  const { packages, limits, payment } = await apiForRender<AdminSponsorship>(
    '/admin/sponsorship',
    '/sponsorship',
  );
  return (
    <main className="space-y-10">
      <div>
        <h1 className="mb-1 text-2xl font-bold">بسته‌ها و سقف‌ها</h1>
        <p className="text-sm text-zinc-500">
          {payment === 'none'
            ? 'پرداخت وصل نیست، پس کسب‌وکارها نمی‌توانند چیزی بخرند.'
            : payment === 'zarinpal'
              ? 'پرداخت با زرین‌پال است و پول واقعی جابه‌جا می‌شود.'
              : 'پرداخت آزمایشی است: خرید تا آخر انجام می‌شود ولی پولی جابه‌جا نمی‌شود.'}
        </p>
      </div>
      <section className="space-y-3">
        <h2 className="text-lg font-bold">بسته‌ها</h2>
        <p className="text-sm text-zinc-500">
          هر بسته برای یک مکان است و خودکار تمدید نمی‌شود. کمپین‌های خریده‌شده با نام، مدت و قیمت
          روز خرید می‌مانند.
        </p>
        <details className={box} data-testid="new-package">
          <summary className="cursor-pointer font-semibold">بسته‌ی تازه</summary>
          <div className="mt-4">
            <PackageForm />
          </div>
        </details>
        {packages.length === 0 && (
          <p className="text-sm text-zinc-500">هنوز بسته‌ای نیست و کسی نمی‌تواند نشان بخرد.</p>
        )}
        <ul className="space-y-2">
          {packages.map((p) => (
            <li key={p.id} className={box} data-testid="package">
              <p>
                <span className="font-semibold">{p.name}</span> · {formatNumberFa(p.days)} روز ·{' '}
                {formatNumberFa(p.priceToman)} تومان{p.launch && ' (قیمت شروع)'} ·{' '}
                {PLACEMENTS_FA[p.placement]} ·{' '}
                <span className={p.active ? 'text-emerald-700' : 'text-zinc-500'}>
                  {p.active ? 'فروخته می‌شود' : 'فروخته نمی‌شود'}
                </span>
              </p>
              <details>
                <summary className="cursor-pointer text-orange-800">تغییر</summary>
                <div className="mt-4">
                  <PackageForm now={p} />
                </div>
              </details>
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-bold">سقف‌ها</h2>
        <div className={box} data-testid="limits">
          <LimitsForm limits={limits} />
        </div>
      </section>
    </main>
  );
}
