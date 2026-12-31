'use client';
import {
  errorCodeFa,
  formatJalaliDate,
  formatNumberFa,
  MAX_WAYPOINTS,
  t,
  tehranDay,
  toPersianDigits,
  type LatLon,
  type PlanTripBody,
  type TripPlan,
} from '@ride/shared';
import type { Basemap } from '@ride/webmap';
import { Icon } from '@ride/ui/web';
import Link from 'next/link';
import { useActionState, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { FuelLevel, TripView } from '@/components/TripView';
import { button, input, Page, Problem } from '@/components/ui';
import { saveTripAction, type Outcome } from '../account/actions';
import { dropDraft, EMPTY, keepDraft, loadDraft, type Draft, type DraftPoint } from './draft';
import { PointMap } from '@/components/PointMap';
import { PointSearch } from '@/components/PointSearch';

export interface Bike {
  key: string;
  name: string;
  tankL: number;
  own: boolean;
}
interface Props {
  /** this page's own address, to come back to after signing in */
  here: string;
  route: { title: string; points: DraftPoint[] } | null;
  bikes: Bike[];
  basemaps: Basemap[];
  signedIn: boolean;
}
const PASSENGER_KG = 70;
const DAY_MS = 86_400_000;
const TITLE = 'برنامه‌ریزی سفر';

const never = () => () => {};
/** The draft lives in the browser, so the page starts there and not on the server. */
export function Planner(props: Props) {
  const inBrowser = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  if (inBrowser) return <PlannerInBrowser {...props} />;
  return (
    <Page title={TITLE}>
      <p>{t('common.loading')}</p>
      <noscript>برای برنامه‌ریزی باید جاوااسکریپت مرورگر روشن باشد.</noscript>
    </Page>
  );
}

function PlannerInBrowser({ here, route, bikes, basemaps, signedIn }: Props) {
  const [d, setDraft] = useState<Draft>(() => loadDraft(here) ?? { ...EMPTY, ...route });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => keepDraft(here, d), [here, d]);
  const set = (patch: Partial<Draft>) => setDraft((old) => ({ ...old, ...patch }));
  const bike = d.bike === null ? bikes.find((b) => b.own) : bikes.find((b) => b.key === d.bike);

  const make = async (pick: number) => {
    setBusy(true);
    setProblem(null);
    const [kind, id] = bike?.key.split(':') ?? [];
    const body: PlanTripBody = {
      waypoints: d.points.map(({ lat, lon }) => ({ lat, lon })),
      options: { preferCurvy: d.preferCurvy, unpaved: d.unpaved, avoidHighways: d.avoidHighways },
      bikeId: kind === 'bike' ? id : null,
      modelId: kind === 'model' ? id : null,
      startFuelL: bike ? (bike.tankL * d.eighths) / 8 : null,
      passengerKg: d.passenger ? PASSENGER_KG : 0,
      departAt: d.depart && `${d.depart.day}T${String(d.depart.hour).padStart(2, '0')}:00:00+03:30`,
      pick,
    };
    try {
      const res = await fetch('/api/plan', { method: 'POST', body: JSON.stringify(body) });
      const answer = (await res.json()) as TripPlan & { error?: string };
      if (res.ok) set({ plan: answer });
      else setProblem(errorCodeFa(answer.error));
    } catch {
      setProblem(errorCodeFa('network'));
    }
    setBusy(false);
  };

  const name = (d.title ?? d.points.map((p) => p.name).join(' تا ')).slice(0, 80);
  if (d.plan)
    return (
      <Page title={name} wide>
        <TripView
          key={d.plan.planId}
          plan={d.plan}
          basemaps={basemaps}
          onPick={(i) => !busy && void make(i)}
        >
          {busy && <p role="status">{t('common.loading')}</p>}
          <Problem>{problem}</Problem>
          <Save planId={d.plan.planId} name={name} here={here} signedIn={signedIn} />
          <button type="button" className={button.other} onClick={() => set({ plan: null })}>
            تغییر مسیر
          </button>
        </TripView>
      </Page>
    );
  return (
    <Page title={TITLE} wide>
      {d.title && <p className="text-h2">{d.title}</p>}
      <div className="space-y-5 lg:grid lg:grid-cols-[26rem_1fr] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8 lg:gap-y-5 lg:space-y-0">
        <Points d={d} set={set} basemaps={basemaps} />
        <div className="space-y-5">
          <Options d={d} set={set} bikes={bikes} bike={bike} />
          <Problem>{problem}</Problem>
          <button
            type="button"
            className={button.main}
            disabled={d.points.length < 2 || busy}
            onClick={() => void make(0)}
          >
            {busy ? t('common.loading') : 'مسیر را بساز'}
          </button>
          {(d.points.length > 0 || route) && (
            <button
              type="button"
              className={button.quiet}
              onClick={() => {
                dropDraft(here);
                setDraft({ ...EMPTY, ...route });
              }}
            >
              از اول
            </button>
          )}
        </div>
      </div>
    </Page>
  );
}

function Save({
  planId,
  name,
  here,
  signedIn,
}: {
  planId: string;
  name: string;
  here: string;
  signedIn: boolean;
}) {
  const [state, act, pending] = useActionState<Outcome, FormData>(
    saveTripAction.bind(null, planId, here),
    null,
  );
  if (!signedIn)
    return (
      <div className="card space-y-3 p-5">
        <p>برای نگه داشتن سفر، دیدنش در گوشی و فرستادنش برای دیگران باید وارد شوی.</p>
        <Link
          href={`/account/login?next=${encodeURIComponent(here)}`}
          className={button.main}
          prefetch={false}
        >
          ورود و ذخیره
        </Link>
      </div>
    );
  return (
    <form action={act} className="card space-y-3 p-5">
      <label className="block space-y-1">
        <span className="font-medium">اسم سفر</span>
        <input name="title" defaultValue={name} maxLength={80} required className={input} />
      </label>
      <Problem>{state?.error}</Problem>
      <button type="submit" disabled={pending} className={button.main}>
        ذخیره در حساب
      </button>
    </form>
  );
}

type Edit = { d: Draft; set: (patch: Partial<Draft>) => void };

function Points({ d, set, basemaps }: Edit & { basemaps: Basemap[] }) {
  const [notice, setNotice] = useState<string | null>(null);
  /** the points of a curated route have no names worth reading */
  const [listed, setListed] = useState(false);
  const { points } = d;
  const full = points.length >= MAX_WAYPOINTS;
  const change = (next: DraftPoint[]) => set({ points: next, title: null });
  const add = (p: DraftPoint) => {
    setNotice(full ? `بیشتر از ${formatNumberFa(MAX_WAYPOINTS)} نقطه نمی‌شود.` : null);
    if (!full) change([...points, p]);
  };
  const addHere = () => {
    setNotice(null);
    const failed = () => setNotice('جایت پیدا نشد. اجازه‌ی موقعیت مرورگر را ببین.');
    if (!('geolocation' in navigator)) return failed();
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => add({ name: 'جای فعلی من', lat: coords.latitude, lon: coords.longitude }),
      failed,
      { timeout: 15_000, maximumAge: 60_000 },
    );
  };
  return (
    <section aria-label="نقطه‌های سفر" className="space-y-4 lg:contents">
      <div className="card space-y-4 p-5">
        {d.title && !listed ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p data-testid="route-points">
              {formatNumberFa(points.length)} نقطه از این مسیر، به ترتیب.
            </p>
            <button type="button" className={button.quiet} onClick={() => setListed(true)}>
              تغییر نقطه‌ها
            </button>
          </div>
        ) : (
          points.length > 0 && (
            <ol className="divide-y divide-line">
              {points.map((p, i) => (
                <li
                  key={`${p.lat},${p.lon},${i}`}
                  data-testid="point"
                  className="flex items-center gap-3"
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent font-bold text-accent-ink">
                    {formatNumberFa(i + 1)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-base">
                    <span className="sr-only">
                      {i === 0 ? 'شروع: ' : i === points.length - 1 ? 'مقصد: ' : 'توقف: '}
                    </span>
                    {p.name}
                  </span>
                  <button
                    type="button"
                    aria-label={`حذف ${p.name}`}
                    className="grid size-12 place-items-center"
                    onClick={() => change(points.filter((_, j) => j !== i))}
                  >
                    <Icon name="close" size={22} />
                  </button>
                </li>
              ))}
            </ol>
          )
        )}
        {!full && <PointSearch label="نقطه‌ی بعدی" onPick={add} />}
      </div>
      <div className="space-y-2 lg:sticky lg:top-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <PointMap
          className="h-72 sm:h-96 lg:h-[calc(100dvh-14rem)]"
          points={points}
          basemaps={basemaps}
          onTap={(p: LatLon) => add({ name: 'نقطه‌ی روی نقشه', ...p })}
        />
        <p className="text-muted">برای افزودن نقطه، روی نقشه بزن.</p>
        <div className="flex flex-wrap gap-x-4">
          {!full && (
            <button type="button" className={button.quiet} onClick={addHere}>
              جای فعلی من
            </button>
          )}
          {points.length >= 2 && (
            <button
              type="button"
              className={button.quiet}
              onClick={() => set({ points: [...points].reverse() })}
            >
              برعکس کردن مسیر
            </button>
          )}
        </div>
        <Problem>{notice}</Problem>
      </div>
    </section>
  );
}

const Check = ({
  on,
  onChange,
  children,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  children: ReactNode;
}) => (
  <label className="flex min-h-12 items-center gap-3">
    <input
      type="checkbox"
      checked={on}
      onChange={(e) => onChange(e.target.checked)}
      className="size-6 accent-accent"
    />
    {children}
  </label>
);
const Pick = ({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string | number;
  onChange: (v: string) => void;
  children: ReactNode;
}) => (
  <label className="block space-y-1">
    <span className="font-medium">{label}</span>
    <select value={value} onChange={(e) => onChange(e.target.value)} className={input}>
      {children}
    </select>
  </label>
);

function Options({ d, set, bikes, bike }: Edit & { bikes: Bike[]; bike: Bike | undefined }) {
  const [now] = useState(() => Date.now());
  const hourNow = Number(new Date(now + 3.5 * 3_600_000).toISOString().slice(11, 13));
  const days = Array.from({ length: 7 }, (_, i) => new Date(now + i * DAY_MS));
  const today = tehranDay(now);
  const groups = [
    ['گاراژ من', bikes.filter((b) => b.own)],
    ['همه‌ی موتورها', bikes.filter((b) => !b.own)],
  ] as const;
  const option = (b: Bike) => (
    <option key={b.key} value={b.key}>
      {b.name}
    </option>
  );
  return (
    <section aria-label="تنظیم سفر" className="card space-y-4 p-5">
      <div className="grid sm:grid-cols-2">
        <Check on={d.preferCurvy} onChange={(preferCurvy) => set({ preferCurvy })}>
          {t('route.preferCurvy')}
        </Check>
        <Check on={d.avoidHighways} onChange={(avoidHighways) => set({ avoidHighways })}>
          {t('route.avoidHighways')}
        </Check>
        <Check on={d.passenger} onChange={(passenger) => set({ passenger })}>
          ترک‌نشین دارم
        </Check>
      </div>
      <p className="text-muted">آزادراه همیشه کنار گذاشته می‌شود.</p>
      <Pick
        label="جاده‌ی خاکی"
        value={d.unpaved}
        onChange={(v) => set({ unpaved: v as Draft['unpaved'] })}
      >
        <option value="any">فرقی ندارد</option>
        <option value="avoid">بدون خاکی</option>
        <option value="prefer">خاکی بهتر</option>
      </Pick>
      <div className="grid gap-4 sm:grid-cols-2">
        <Pick
          label="روز حرکت"
          value={d.depart?.day ?? ''}
          onChange={(day) =>
            set({
              depart: day
                ? { day, hour: day === today ? Math.min(hourNow + 1, 23) : (d.depart?.hour ?? 7) }
                : null,
            })
          }
        >
          <option value="">همین حالا</option>
          {days.map((at, i) => (
            <option key={i} value={tehranDay(at)}>
              {['امروز، ', 'فردا، '][i] ?? ''}
              {formatJalaliDate(at)}
            </option>
          ))}
        </Pick>
        {d.depart && (
          <Pick
            label="ساعت حرکت"
            value={d.depart.hour}
            onChange={(h) => set({ depart: { ...d.depart!, hour: Number(h) } })}
          >
            {Array.from({ length: 24 }, (_, h) => h)
              .filter((h) => d.depart!.day !== today || h >= hourNow)
              .map((h) => (
                <option key={h} value={h}>
                  {toPersianDigits(`${String(h).padStart(2, '0')}:00`)}
                </option>
              ))}
          </Pick>
        )}
      </div>
      <Pick label="موتور" value={bike?.key ?? ''} onChange={(v) => set({ bike: v })}>
        <option value="">بدون حساب بنزین</option>
        {groups.map(
          ([label, list]) =>
            list.length > 0 && (
              <optgroup key={label} label={label}>
                {list.map(option)}
              </optgroup>
            ),
        )}
      </Pick>
      {bike && (
        <FuelLevel
          label="بنزین الان"
          eighths={d.eighths}
          onChange={(eighths) => set({ eighths })}
        />
      )}
    </section>
  );
}
