'use client';
import { fuelRange, planFuelStops } from '@ride/models';
import {
  agoFa,
  ALERT_FA,
  durationFa,
  eighthsFa,
  FACTOR_FA,
  formatDecimalFa,
  formatJalaliDate,
  formatNumberFa,
  formatTehranTime,
  kmFa,
  planCreditsFa,
  preferenceNoteFa,
  WARNING_FA,
  type PlanWarning,
  type TripPlan,
} from '@ride/shared';
import type { Basemap } from '@ride/webmap';
import { useMemo, useState, type ReactNode } from 'react';
import { ElevationChart } from './ElevationChart';
import LineMap from './LineMap';
import { DifficultyFactors, Note, outOfTen } from './ui';

/** Before anything else; the rest must not push distance and time off the first screen. */
const SAFETY: ReadonlySet<PlanWarning> = new Set<PlanWarning>([
  'mock_geometry',
  'motorway_unchecked',
  'motorcycle_profile_not_supported',
]);
const Warnings = ({ of }: { of: PlanWarning[] }) =>
  of.map((w) => <Note key={w}>{WARNING_FA[w]}</Note>);

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-edge pt-4">
      <h2 className="text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}
const Fact = ({ label, value, testId }: { label: string; value: string; testId: string }) => (
  <div>
    <dt className="text-sm text-dust">{label}</dt>
    <dd className="text-2xl font-bold" data-testid={testId}>
      {value}
    </dd>
  </div>
);

/** Everything about a planned trip; says the same as the trip screen in the app. */
export function TripView({
  plan,
  basemaps,
  onPick,
}: {
  plan: TripPlan;
  basemaps: Basemap[];
  /** plan another alternative in full */
  onPick?: (index: number) => void;
}) {
  const { difficulty, elevation, weather } = plan;
  const [startL, setStartL] = useState(plan.fuel?.startL ?? 0);
  const [now] = useState(() => Date.now());
  const fuel = useMemo(() => {
    if (!plan.fuel) return null;
    const { reserveL, tankL, cumHighL, stations } = plan.fuel;
    const curve = { distM: plan.profile.distM, cumHighL, startL, reserveL };
    return { range: fuelRange(curve), stops: planFuelStops({ ...curve, tankL, stations }) };
  }, [plan, startL]);
  const note = preferenceNoteFa(plan);
  const depart = new Date(plan.departAt);

  return (
    <div className="space-y-5" data-testid="trip-view">
      <Warnings of={plan.warnings.filter((w) => SAFETY.has(w))} />
      <LineMap
        key={plan.planId}
        line={plan.geometry as [number, number][]}
        points={plan.waypoints}
        basemaps={basemaps}
      />
      {onPick && plan.alternatives.length > 1 && (
        <div className="flex gap-2 overflow-x-auto" role="group" aria-label="مسیرهای دیگر">
          {plan.alternatives.map((a, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={i === plan.picked}
              onClick={() => i !== plan.picked && onPick(i)}
              className={`min-w-32 flex-1 rounded-lg border-2 p-2 ${i === plan.picked ? 'border-sign bg-verge' : 'border-edge'}`}
            >
              <span className="block font-bold">{kmFa(a.distanceM)}</span>
              <span className="text-dust">{durationFa(a.durationS)}</span>
            </button>
          ))}
        </div>
      )}
      <dl className="grid grid-cols-2 gap-4">
        <Fact label="مسافت" value={kmFa(plan.distanceM)} testId="trip-distance" />
        <Fact label="زمان سواری" value={durationFa(plan.durationS)} testId="trip-duration" />
      </dl>
      <p className="text-dust">
        حرکت {formatJalaliDate(depart)}، ساعت {formatTehranTime(depart)}. رسیدن حدود{' '}
        {formatTehranTime(new Date(plan.arriveAt))}، بدون توقف.
      </p>

      <Section title="سختی">
        <p className="text-2xl font-bold" data-testid="trip-difficulty">
          {outOfTen(difficulty.score)}
        </p>
        <DifficultyFactors
          factors={difficulty.breakdown.map((f) => ({
            key: f.key,
            name: FACTOR_FA[f.key] ?? f.key,
            sub: f.sub,
          }))}
        />
      </Section>

      {plan.droppedMotorway > 0 && (
        <p>{formatNumberFa(plan.droppedMotorway)} مسیر از آزادراه می‌گذشت و کنار گذاشته شد.</p>
      )}
      {note && <Note>{note}</Note>}
      <Warnings of={plan.warnings.filter((w) => !SAFETY.has(w))} />

      {elevation && plan.profile.elevationM && (
        <Section title="ارتفاع">
          <ElevationChart
            distM={plan.profile.distM}
            elevationM={plan.profile.elevationM}
            marksM={fuel?.stops.stops.map((s) => s.atM)}
          />
          <p>
            {formatNumberFa(Math.round(elevation.gainM))} متر سربالایی، بلندترین نقطه{' '}
            {formatNumberFa(Math.round(elevation.maxM))} متر
          </p>
        </Section>
      )}

      <Section title="بنزین">
        {plan.fuel && fuel ? (
          <>
            <p className="text-2xl font-bold" data-testid="fuel-range">
              {formatDecimalFa(plan.fuel.lowL)} تا {formatDecimalFa(plan.fuel.highL)} لیتر
            </p>
            <p>
              {formatDecimalFa(plan.fuel.per100.low)} تا {formatDecimalFa(plan.fuel.per100.high)}{' '}
              لیتر در صد کیلومتر
            </p>
            {!plan.fuel.calibrated && <p className="text-dust">کالیبره نشده، تخمین مهندسی است.</p>}
            <FuelLevel
              label="بنزین در شروع"
              eighths={Math.round((startL / plan.fuel.tankL) * 8)}
              onChange={(e) => setStartL((plan.fuel!.tankL * e) / 8)}
            />
            <FuelAdvice plan={plan.fuel} {...fuel} />
          </>
        ) : (
          <p>برای حساب بنزین، موتور را انتخاب کن و مسیر را دوباره بساز.</p>
        )}
      </Section>

      {weather && (
        <Section title="هوای مسیر">
          {weather.score && (
            <p className="text-2xl font-bold">
              امتیاز {formatNumberFa(weather.score.score)} از {formatNumberFa(100)}
            </p>
          )}
          {weather.alerts.map((a, i) => (
            <Note key={i}>
              {ALERT_FA[a.kind](a.worst)}، کیلومتر {formatNumberFa(Math.round(a.fromM / 1000))}
              {a.toM > a.fromM && ` تا ${formatNumberFa(Math.round(a.toM / 1000))}`}
            </Note>
          ))}
          {weather.score && !weather.alerts.length && <p>هشداری برای این مسیر نیست.</p>}
          <p className="text-dust" suppressHydrationWarning>
            پیش‌بینی {agoFa(weather.fetchedAt, now)} گرفته شده است.
          </p>
        </Section>
      )}
      <p className="text-sm text-dust">{planCreditsFa(plan).join('، ')}</p>
    </div>
  );
}

export function FuelLevel({
  label,
  eighths,
  onChange,
}: {
  label: string;
  eighths: number;
  onChange: (eighths: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex justify-between">
        <span className="font-medium">{label}</span>
        <span className="font-bold">{eighthsFa(eighths)}</span>
      </span>
      <input
        type="range"
        min={0}
        max={8}
        step={1}
        value={eighths}
        aria-valuetext={eighthsFa(eighths)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-12 w-full accent-sign"
      />
    </label>
  );
}

function FuelAdvice({
  plan,
  range,
  stops,
}: {
  plan: NonNullable<TripPlan['fuel']>;
  range: ReturnType<typeof fuelRange>;
  stops: ReturnType<typeof planFuelStops>;
}) {
  return (
    <>
      {stops.stops.length > 0 && (
        <ol className="space-y-3">
          {stops.stops.map((s) => {
            const station = plan.stations.find((x) => x.id === s.id);
            return (
              <li key={s.id} className="border-s-4 border-sign ps-3">
                <span className="block font-bold">{station?.name}</span>
                کیلومتر {formatNumberFa(Math.round(s.atM / 1000))}، حدود {formatDecimalFa(s.fillL)}{' '}
                لیتر بزن. {formatDecimalFa(s.detourM / 1000)} کیلومتر راه اضافه (تخمینی).
                {!station?.fuelTypes.length && (
                  <span className="block text-dust">نوع سوخت معلوم نیست. قبلش زنگ بزن.</span>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {stops.feasible ? (
        stops.stops.length === 0 && (
          <p>
            نیازی به بنزین زدن نیست. بعد از مسیر هم حدود{' '}
            {formatNumberFa(Math.floor(range.kmAfterRoute))} کیلومتر تا ذخیره داری.
          </p>
        )
      ) : (
        <p role="alert" className="rounded-lg border-s-8 border-red-700 bg-red-50 px-4 py-2">
          {stops.problem === 'start_below_reserve'
            ? 'بنزینت همین حالا از ذخیره کمتر است. اول بنزین بزن.'
            : `بعد از ${formatNumberFa(Math.floor((stops.reserveAtM ?? 0) / 1000))} کیلومتر به ذخیره می‌رسی و در داده‌های ما پمپ‌بنزین دیگری در دسترس نیست. از محلی‌ها بپرس یا بنزین همراه ببر.`}
        </p>
      )}
    </>
  );
}
