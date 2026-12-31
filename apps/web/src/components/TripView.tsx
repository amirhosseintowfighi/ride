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
import { DifficultyFactors, Note, outOfTen, PreviewMark, Section } from './ui';

/** Before anything else; the rest must not push distance and time off the first screen. */
const SAFETY: ReadonlySet<PlanWarning> = new Set<PlanWarning>([
  'mock_geometry',
  'motorway_unchecked',
  'motorcycle_profile_not_supported',
]);
const Warnings = ({ of }: { of: PlanWarning[] }) =>
  of.map((w) => <Note key={w}>{WARNING_FA[w]}</Note>);

const Fact = ({ label, value, testId }: { label: string; value: string; testId: string }) => (
  <div>
    <dt className="text-caption text-muted">{label}</dt>
    <dd className="text-h2" data-testid={testId}>
      {value}
    </dd>
  </div>
);

/** Everything about a planned trip; says the same as the trip screen in the app. */
export function TripView({
  plan,
  basemaps,
  onPick,
  children,
}: {
  plan: TripPlan;
  basemaps: Basemap[];
  /** plan another alternative in full */
  onPick?: (index: number) => void;
  /** what can be done with it, at the end of the panel */
  children?: ReactNode;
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
    <div
      className="space-y-5 lg:grid lg:grid-cols-[24rem_1fr] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8 lg:gap-y-5 lg:space-y-0"
      data-testid="trip-view"
    >
      <div className="space-y-3">
        <Warnings of={plan.warnings.filter((w) => SAFETY.has(w))} />
        {plan.warnings.includes('mock_geometry') && <PreviewMark />}
      </div>
      <LineMap
        key={plan.planId}
        line={plan.geometry as [number, number][]}
        points={plan.waypoints}
        basemaps={basemaps}
        className="h-80 sm:h-96 lg:sticky! lg:top-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-[calc(100dvh-8rem)]"
      />
      <div className="space-y-5">
        {onPick && plan.alternatives.length > 1 && (
          <div className="flex gap-2 overflow-x-auto" role="group" aria-label="مسیرهای دیگر">
            {plan.alternatives.map((a, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={i === plan.picked}
                onClick={() => i !== plan.picked && onPick(i)}
                className={`ui-press min-h-14 min-w-32 flex-1 rounded-control border p-2 transition-colors ${i === plan.picked ? 'border-accent bg-accent text-accent-ink' : 'border-control-line bg-surface'}`}
              >
                <span className="block font-bold">{kmFa(a.distanceM)}</span>
                <span>{durationFa(a.durationS)}</span>
              </button>
            ))}
          </div>
        )}
        <div className="card space-y-3 p-5">
          <dl className="grid grid-cols-2 gap-4">
            <Fact label="مسافت" value={kmFa(plan.distanceM)} testId="trip-distance" />
            <Fact label="زمان سواری" value={durationFa(plan.durationS)} testId="trip-duration" />
          </dl>
          <p className="text-muted">
            حرکت {formatJalaliDate(depart)}، ساعت {formatTehranTime(depart)}. رسیدن حدود{' '}
            {formatTehranTime(new Date(plan.arriveAt))}، بدون توقف.
          </p>
        </div>

        <Section id="difficulty" title="سختی">
          <p className="text-h2" data-testid="trip-difficulty">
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
          <Section id="heights" title="ارتفاع">
            {plan.warnings.includes('mock_elevation') && <PreviewMark />}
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

        <Section id="fuel" title="بنزین">
          {plan.fuel && fuel ? (
            <>
              <p className="text-h2" data-testid="fuel-range">
                {formatDecimalFa(plan.fuel.lowL)} تا {formatDecimalFa(plan.fuel.highL)} لیتر
              </p>
              <p>
                {formatDecimalFa(plan.fuel.per100.low)} تا {formatDecimalFa(plan.fuel.per100.high)}{' '}
                لیتر در صد کیلومتر
              </p>
              {!plan.fuel.calibrated && (
                <p className="text-muted">کالیبره نشده، تخمین مهندسی است.</p>
              )}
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
          <Section id="weather" title="هوای مسیر">
            {plan.warnings.includes('mock_weather') && <PreviewMark />}
            {weather.score && (
              <p className="text-h2">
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
            <p className="text-muted" suppressHydrationWarning>
              پیش‌بینی {agoFa(weather.fetchedAt, now)} گرفته شده است.
            </p>
          </Section>
        )}
        <p className="text-caption text-muted">{planCreditsFa(plan).join('، ')}</p>
        {children}
      </div>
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
        className="h-12 w-full accent-accent"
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
              <li key={s.id} className="border-s-4 border-accent ps-3">
                <span className="block font-bold">{station?.name}</span>
                کیلومتر {formatNumberFa(Math.round(s.atM / 1000))}، حدود {formatDecimalFa(s.fillL)}{' '}
                لیتر بزن. {formatDecimalFa(s.detourM / 1000)} کیلومتر راه اضافه (تخمینی).
                {!station?.fuelTypes.length && (
                  <span className="block text-muted">نوع سوخت معلوم نیست. قبلش زنگ بزن.</span>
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
        <Note kind="danger" role="alert">
          {stops.problem === 'start_below_reserve'
            ? 'بنزینت همین حالا از ذخیره کمتر است. اول بنزین بزن.'
            : `بعد از ${formatNumberFa(Math.floor((stops.reserveAtM ?? 0) / 1000))} کیلومتر به ذخیره می‌رسی و در داده‌های ما پمپ‌بنزین دیگری در دسترس نیست. از محلی‌ها بپرس یا بنزین همراه ببر.`}
        </Note>
      )}
    </>
  );
}
