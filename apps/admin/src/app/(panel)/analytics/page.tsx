import type { Analytics, Me } from '@ride/shared';
import { AD_SLOTS_FA, formatJalaliDate, formatNumberFa } from '@ride/shared';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { apiForRender, canReviewBusiness } from '@/lib/session';
import { DayChart } from './DayChart';

const PERIODS = [7, 30, 90];
const fa = (n: number) => formatNumberFa(Math.round(n));

const Card = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
  <section className="rounded-xl border border-zinc-200 bg-white p-4">
    <h2 className="font-semibold">{title}</h2>
    {note && <p className="text-xs text-zinc-500">{note}</p>}
    <div className="mt-3">{children}</div>
  </section>
);

/** A row of a ranking: name, bar, number. */
const Row = ({ name, n, of }: { name: ReactNode; n: number; of: number }) => (
  <li className="grid grid-cols-[10rem_1fr_3rem] items-center gap-3 text-sm">
    <span>{name}</span>
    <span className="h-3">
      <span
        className="block h-3 rounded-e bg-orange-700"
        style={{ width: `${of ? (100 * n) / of : 0}%` }}
      />
    </span>
    <span>{fa(n)}</span>
  </li>
);

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const asked = Number((await searchParams).days);
  const days = PERIODS.includes(asked) ? asked : 30;
  const here = `/analytics?days=${days}`;
  const [me, a] = await Promise.all([
    apiForRender<Me>('/me', here),
    apiForRender<Analytics>(`/admin/analytics?days=${days}`, here),
  ]);
  const sum = (k: 'newRiders' | 'rides' | 'km') => a.days.reduce((s, d) => s + d[k], 0);
  const series = (k: keyof Analytics['days'][number]) =>
    a.days.map((d) => ({ day: d.day, value: Number(d[k]) }));
  const fromSharing = `فقط از ${fa(a.sharingRiders)} نفری که فرستادن جمع سفرها را روشن کرده‌اند`;
  const waiting = [
    { href: '/moderation', label: 'عکس', n: a.waiting.photos },
    { href: '/moderation/reviews', label: 'نظر', n: a.waiting.reviews },
    { href: '/moderation/hazards', label: 'خطر', n: a.waiting.hazards },
    { href: '/moderation/replies', label: 'پاسخ', n: a.waiting.replies },
    ...(canReviewBusiness(me)
      ? [
          { href: '/businesses', label: 'کسب‌وکار', n: a.waiting.businesses },
          { href: '/claims', label: 'درخواست مکان', n: a.waiting.claims },
          { href: '/campaigns', label: 'کمپین', n: a.waiting.campaigns },
        ]
      : []),
  ];
  return (
    <main className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-2xl font-bold">آمار</h1>
        <nav className="flex gap-4 text-sm" aria-label="بازه">
          {PERIODS.map((p) => (
            <Link
              key={p}
              href={`/analytics?days=${p}`}
              aria-current={p === days ? 'page' : undefined}
              className={p === days ? 'font-bold' : 'text-orange-800 hover:underline'}
            >
              {fa(p)} روز
            </Link>
          ))}
        </nav>
        <p className="ms-auto text-sm">
          منتظر بررسی:{' '}
          {waiting.map((w) => (
            <Link key={w.href} href={w.href} className="ms-3 text-orange-800 hover:underline">
              {fa(w.n)} {w.label}
            </Link>
          ))}
        </p>
      </div>
      <p className="text-sm text-zinc-500">
        روزها به وقت تهران است و امروز هنوز تمام نشده. کارکنان شمرده نمی‌شوند.
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        {(
          [
            ['activeRiders', 'موتورسوارهای فعال', 'نفر', a.activeRiders, 'هر نفر در بازه یک بار'],
            ['newRiders', 'حساب‌های تازه', 'حساب', sum('newRiders'), undefined],
            ['rides', 'سفرهای ثبت‌شده', 'سفر', sum('rides'), fromSharing],
            ['km', 'مسافت', 'کیلومتر', sum('km'), fromSharing],
          ] as const
        ).map(([key, title, unit, total, note]) => (
          <div key={key} data-testid="chart">
            <Card title={`${title}: ${fa(total)} ${unit}`} note={note}>
              <DayChart data={series(key)} unit={unit} />
            </Card>
          </div>
        ))}

        <Card
          title="مسیرهای پرطرفدار"
          note="چند بار «این مسیر را برو» زده شده؛ هر نفر در هر روز یک بار"
        >
          {a.routes.length === 0 ? (
            <p className="text-sm text-zinc-500">هنوز کسی مسیری را به برنامه‌ریز نبرده.</p>
          ) : (
            <ol className="space-y-2">
              {a.routes.map((r) => (
                <Row
                  key={r.id}
                  name={
                    <Link href={`/routes/${r.id}`} className="text-orange-800 hover:underline">
                      {r.title}
                    </Link>
                  }
                  n={r.starts}
                  of={a.routes[0]!.starts}
                />
              ))}
            </ol>
          )}
        </Card>

        <Card
          title="تبلیغ‌ها"
          note="هر بار دیده شدن، نه هر نفر. ثبت نمی‌شود چه کسی دیده؛ برای همین عددها تقریبی‌اند."
        >
          <table className="w-full text-sm">
            <thead>
              <tr className="text-zinc-500">
                {['جا', 'دیده شد', 'باز شد'].map((h) => (
                  <th key={h} scope="col" className="py-1 text-start font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                ...a.ads.slots.map((s) => ({ ...s, name: AD_SLOTS_FA[s.slot] })),
                { ...a.ads.places, slot: 'places', name: 'مکان‌های سپانسری' },
              ].map((s) => (
                <tr key={s.slot} className="border-t border-zinc-100" data-testid={`ads-${s.slot}`}>
                  <td className="py-1">{s.name}</td>
                  <td>{fa(s.views)}</td>
                  <td>{fa(s.clicks)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-sm">
            <Link href="/ads" className="text-orange-800 hover:underline">
              جزئیات هر تبلیغ
            </Link>
          </p>
        </Card>
      </div>

      <details className="rounded-xl border border-zinc-200 bg-white p-4 text-sm">
        <summary className="cursor-pointer">جدول عددها</summary>
        <table className="mt-3 w-full">
          <thead>
            <tr className="text-start text-zinc-500">
              {['روز', 'فعال', 'حساب تازه', 'سفر', 'کیلومتر'].map((h) => (
                <th key={h} scope="col" className="py-1 text-start font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {a.days.toReversed().map((d) => (
              <tr key={d.day} className="border-t border-zinc-100" data-testid="day-row">
                <td className="py-1">{formatJalaliDate(new Date(`${d.day}T08:00:00Z`))}</td>
                <td>{fa(d.activeRiders)}</td>
                <td>{fa(d.newRiders)}</td>
                <td>{fa(d.rides)}</td>
                <td>{fa(d.km)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </main>
  );
}
