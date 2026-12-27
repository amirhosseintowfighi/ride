import type { AdsOverview, Me } from '@ride/shared';
import { AD_SLOTS_FA, jalaliDayNumeric } from '@ride/shared';
import Link from 'next/link';
import { apiForRender, canWriteAds } from '@/lib/session';
import { countsFa, periodFa } from './fields';
import { AdForm, DeleteAd, SlotSwitch } from './Forms';

const box = 'rounded-md border border-zinc-200 bg-white p-3 text-sm';
const dates = (p: { startsOn: string; endsOn: string }) =>
  `از ${jalaliDayNumeric(p.startsOn)} تا ${jalaliDayNumeric(p.endsOn)}`;

export default async function AdsPage() {
  const [me, o] = await Promise.all([
    apiForRender<Me>('/me', '/ads'),
    apiForRender<AdsOverview>('/admin/ads', '/ads'),
  ]);
  const canWrite = canWriteAds(me);
  return (
    <main className="space-y-10">
      <div>
        <h1 className="mb-1 text-2xl font-bold">تبلیغ‌ها</h1>
        <p className="text-sm text-zinc-500">
          فقط در پنج صفحه‌ی زیر، همیشه با کلمه‌ی «تبلیغ». روی نقشه، در مسیریابی، هنگام ثبت سفر و در
          کمک اضطراری هیچ‌وقت تبلیغ نیست. عددها از روز اول‌اند و ثبت نمی‌شود چه کسی دیده است.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">جاها</h2>
        <p className="text-sm text-zinc-500">
          جایی که تبلیغ مستقیم ندارد{' '}
          {o.network === 'none' ? (
            'خالی می‌ماند؛ شبکه‌ی تبلیغی وصل نیست.'
          ) : (
            <>
              از شبکه‌ی <code dir="ltr">{o.network}</code> پر می‌شود
              {o.network === 'mock' && ' (آگهی نمونه، برای آزمایش)'}.
            </>
          )}
        </p>
        <ul className="space-y-2">
          {o.placements.map((p) => (
            <li
              key={p.slot}
              className={`${box} flex flex-wrap items-center gap-4`}
              data-testid={`slot-${p.slot}`}
            >
              <span className="font-semibold">{AD_SLOTS_FA[p.slot]}</span>
              <span className={p.enabled ? 'text-emerald-700' : 'text-zinc-500'}>
                {p.enabled ? 'روشن است' : 'خاموش است'}
              </span>
              <span className="text-zinc-500">{countsFa(p)}</span>
              {canWrite && (
                <span className="ms-auto">
                  <SlotSwitch slot={p.slot} enabled={p.enabled} />
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">تبلیغ‌های مستقیم</h2>
        {canWrite && (
          <details className={box} data-testid="new-ad">
            <summary className="cursor-pointer font-semibold">تبلیغ تازه</summary>
            <div className="mt-4">
              <AdForm />
            </div>
          </details>
        )}
        {o.ads.length === 0 && <p className="text-sm text-zinc-500">هنوز تبلیغی ثبت نشده.</p>}
        <ul className="space-y-2">
          {o.ads.map((a) => (
            <li key={a.id} className={`${box} space-y-1`} data-testid="ad">
              <p>
                <span className="font-semibold">{a.title}</span> · {a.advertiser} ·{' '}
                <span className="font-semibold">{periodFa(a)}</span>
              </p>
              <p className="text-zinc-500">
                {dates(a)} · {a.slots.map((s) => AD_SLOTS_FA[s]).join('، ')}
              </p>
              <p>{countsFa(a)}</p>
              {canWrite && (
                <details>
                  <summary className="cursor-pointer text-orange-800">تغییر</summary>
                  <div className="mt-4">
                    <AdForm ad={a} />
                    <DeleteAd id={a.id} />
                  </div>
                </details>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">مکان‌های سپانسری</h2>
        <p className="text-sm text-zinc-500">
          از صفحه‌ی هر{' '}
          <Link href="/places" className="text-orange-800 hover:underline">
            مکان
          </Link>{' '}
          تنظیم می‌شود. آن‌ها که کسب‌وکارها خریده‌اند در{' '}
          <Link href="/campaigns" className="text-orange-800 hover:underline">
            کمپین‌ها
          </Link>{' '}
          هستند. «دیده شد» یعنی در نتیجه‌ی جست‌وجو، «باز شد» یعنی کارتش.
        </p>
        {o.places.length === 0 && <p className="text-sm text-zinc-500">هیچ مکانی سپانسری نیست.</p>}
        <ul className="space-y-2">
          {o.places.map((p) => (
            <li
              key={p.placeId}
              className={`${box} space-y-1`}
              data-testid={`sponsored-${p.placeId}`}
            >
              <p>
                <Link href={`/places/${p.placeId}`} className="text-orange-800 hover:underline">
                  {p.placeName}
                </Link>{' '}
                · {p.label} · <span className="font-semibold">{periodFa(p)}</span>
              </p>
              <p className="text-zinc-500">{dates(p)}</p>
              <p>{countsFa(p)}</p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
