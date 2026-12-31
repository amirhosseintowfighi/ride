import type { Analytics, Me } from '@ride/shared';
import { AD_SLOTS_FA, formatJalaliDate, formatNumberFa } from '@ride/shared';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { PageHead, Summary, Tabs } from '@/components/ui';
import { apiForRender, canReviewBusiness } from '@/lib/session';
import { DayChart } from './DayChart';

const PERIODS = [7, 30, 90];
const fa = (n: number) => formatNumberFa(Math.round(n));

const Card = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
  <section className="card h-full p-4">
    <h2 className="font-bold">{title}</h2>
    {note && <p className="text-caption text-muted">{note}</p>}
    <div className="mt-3">{children}</div>
  </section>
);

/** A row of a ranking: name, bar, number. */
const Row = ({ name, n, of }: { name: ReactNode; n: number; of: number }) => (
  <li className="grid grid-cols-[10rem_1fr_3rem] items-center gap-3">
    <span>{name}</span>
    <span className="h-3">
      <span
        className="block h-3 rounded-e bg-accent"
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
    <main className="space-y-6">
      <PageHead
        title="آمار"
        note="روزها به وقت تهران است و امروز هنوز تمام نشده. کارکنان شمرده نمی‌شوند."
      />
      <Tabs
        label="بازه"
        items={PERIODS.map((p) => ({
          href: `/analytics?days=${p}`,
          label: `${fa(p)} روز`,
          on: p === days,
        }))}
      />
      <p className="flex flex-wrap items-center gap-x-4">
        منتظر بررسی:
        {waiting.map((w) => (
          <Link
            key={w.href}
            href={w.href}
            className="link inline-flex min-h-12 items-center lg:min-h-0"
          >
            {fa(w.n)} {w.label}
          </Link>
        ))}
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
            <p className="text-muted">هنوز کسی مسیری را به برنامه‌ریز نبرده.</p>
          ) : (
            <ol className="space-y-2">
              {a.routes.map((r) => (
                <Row
                  key={r.id}
                  name={
                    <Link href={`/routes/${r.id}`} className="link">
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
          <table className="w-full tabular-nums">
            <thead>
              <tr className="text-caption text-muted">
                {['جا', 'دیده شد', 'باز شد'].map((h) => (
                  <th key={h} scope="col" className="py-1 text-start">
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
                <tr
                  key={s.slot}
                  className="border-t border-line [&>td]:h-10"
                  data-testid={`ads-${s.slot}`}
                >
                  <td className="py-1">{s.name}</td>
                  <td>{fa(s.views)}</td>
                  <td>{fa(s.clicks)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3">
            <Link href="/ads" className="link">
              جزئیات هر تبلیغ
            </Link>
          </p>
        </Card>
      </div>

      <details className="card p-4">
        <Summary>جدول عددها</Summary>
        <table className="mt-2 w-full tabular-nums">
          <thead>
            <tr className="text-caption text-muted">
              {['روز', 'فعال', 'حساب تازه', 'سفر', 'کیلومتر'].map((h) => (
                <th key={h} scope="col" className="py-1 text-start">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {a.days.toReversed().map((d) => (
              <tr key={d.day} className="border-t border-line [&>td]:h-10" data-testid="day-row">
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
