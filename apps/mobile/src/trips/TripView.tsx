import { PreviewMark } from '../preview/PreviewMark';
import { fuelRange, planFuelStops } from '@ride/models';
import {
  formatJalaliDate,
  formatDecimalFa,
  formatNumberFa,
  formatTehranTime,
  planCreditsFa,
  type PlanWarning,
  type TripPlan,
} from '@ride/shared';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { space } from '@ride/ui';
import { View } from 'react-native';
import { themed, Txt } from '../design/theme';
import { Card, Choice, Note, Stepper } from '../ui';
import { Fact } from '../ui/Fact';
import { DifficultyFactors } from './DifficultyFactors';
import { ElevationChart } from './ElevationChart';
import { RouteMap } from './RouteMap';
import {
  agoFa,
  ALERT_FA,
  durationFa,
  eighthsFa,
  kmFa,
  preferenceNoteFa,
  WARNING_FA,
} from './format';

/** Everything about a planned trip. Works from the plan alone, so also offline. */
export function TripView({
  plan,
  onPick,
}: {
  plan: TripPlan;
  /** plan another alternative in full; needs the API */
  onPick?: (index: number) => void;
}) {
  const s = useStyles();
  const [startL, setStartL] = useState(plan.fuel?.startL ?? 0);
  const fuel = useMemo(() => {
    if (!plan.fuel) return null;
    const { reserveL, tankL, cumHighL, stations } = plan.fuel;
    const curve = { distM: plan.profile.distM, cumHighL, startL, reserveL };
    return { range: fuelRange(curve), stops: planFuelStops({ ...curve, tankL, stations }) };
  }, [plan, startL]);
  const line = useMemo(() => [plan.geometry], [plan.geometry]);
  const note = preferenceNoteFa(plan);
  const credits = planCreditsFa(plan);
  const { difficulty, elevation, weather } = plan;

  return (
    <View style={s.root} testID="trip-view">
      <Warnings of={plan.warnings.filter((w) => SAFETY.has(w))} />

      <RouteMap lines={line} />
      {plan.warnings.includes('mock_geometry') && <PreviewMark />}

      {onPick && plan.alternatives.length > 1 && (
        <View style={s.row}>
          {plan.alternatives.map((a, i) => (
            <Choice
              key={i}
              testID={`alternative-${i}`}
              on={i === plan.picked}
              onPress={() => i !== plan.picked && onPick(i)}
              style={s.alternative}
            >
              <Txt as="h2">{kmFa(a.distanceM)}</Txt>
              <Txt>{durationFa(a.durationS)}</Txt>
            </Choice>
          ))}
        </View>
      )}

      <Card>
        <View style={s.row}>
          <Fact label="مسافت" value={kmFa(plan.distanceM)} testID="trip-distance" />
          <Fact label="زمان سواری" value={durationFa(plan.durationS)} testID="trip-duration" />
        </View>
        <Txt tone="muted">
          حرکت {formatJalaliDate(new Date(plan.departAt))}، ساعت{' '}
          {formatTehranTime(new Date(plan.departAt))}. رسیدن حدود{' '}
          {formatTehranTime(new Date(plan.arriveAt))}، بدون توقف.
        </Txt>
      </Card>

      <Section title="سختی">
        <Txt as="h2" testID="trip-difficulty">
          {formatDecimalFa(difficulty.score)} از {formatNumberFa(10)}
        </Txt>
        <DifficultyFactors factors={difficulty.breakdown} />
      </Section>

      {plan.droppedMotorway > 0 && (
        <Txt>{formatNumberFa(plan.droppedMotorway)} مسیر از آزادراه می‌گذشت و کنار گذاشته شد.</Txt>
      )}
      {note && (
        <Note kind="info" testID="preference-note">
          {note}
        </Note>
      )}
      <Warnings of={plan.warnings.filter((w) => !SAFETY.has(w))} />

      {elevation && plan.profile.elevationM && (
        <Section title="ارتفاع">
          {plan.warnings.includes('mock_elevation') && <PreviewMark />}
          <ElevationChart
            distM={plan.profile.distM}
            elevationM={plan.profile.elevationM}
            marksM={fuel?.stops.stops.map((s) => s.atM)}
          />
          <Txt testID="trip-elevation">
            صعود {formatNumberFa(elevation.gainM)} متر · بلندترین نقطه{' '}
            {formatNumberFa(elevation.maxM)} متر
          </Txt>
        </Section>
      )}

      <Section title="بنزین">
        {plan.fuel && fuel ? (
          <>
            <Txt as="h2" testID="fuel-range">
              {formatDecimalFa(plan.fuel.lowL)} تا {formatDecimalFa(plan.fuel.highL)} لیتر
            </Txt>
            <Txt>
              {formatDecimalFa(plan.fuel.per100.low)} تا {formatDecimalFa(plan.fuel.per100.high)}{' '}
              لیتر در صد کیلومتر
            </Txt>
            {!plan.fuel.calibrated && (
              <Txt tone="muted" testID="fuel-uncalibrated">
                کالیبره نشده · تخمین مهندسی
              </Txt>
            )}
            <Stepper
              label="بنزین در شروع"
              value={startL}
              onChange={setStartL}
              step={plan.fuel.tankL / 8}
              min={0}
              max={plan.fuel.tankL}
              format={(l) => eighthsFa(Math.round((l / plan.fuel!.tankL) * 8))}
            />
            <FuelAdvice plan={plan.fuel} {...fuel} />
          </>
        ) : (
          <Txt>برای حساب بنزین، موتورت را به گاراژ اضافه کن.</Txt>
        )}
      </Section>

      {weather && (
        <Section title="هوای مسیر">
          {plan.warnings.includes('mock_weather') && <PreviewMark />}
          {weather.score && (
            <Txt as="h2" testID="weather-score">
              امتیاز {formatNumberFa(weather.score.score)} از {formatNumberFa(100)}
            </Txt>
          )}
          {weather.alerts.map((a, i) => (
            <Note key={i} testID={`alert-${a.kind}`}>
              {ALERT_FA[a.kind](a.worst)}، کیلومتر {formatNumberFa(Math.round(a.fromM / 1000))}
              {a.toM > a.fromM ? ` تا ${formatNumberFa(Math.round(a.toM / 1000))}` : ''}
            </Note>
          ))}
          {weather.score && !weather.alerts.length && <Txt>هشداری برای این مسیر نیست.</Txt>}
          <WeatherAge fetchedAt={weather.fetchedAt} />
        </Section>
      )}
      {credits.length > 0 && (
        <Txt as="caption" tone="muted" testID="credits">
          {credits.join('\n')}
        </Txt>
      )}
    </View>
  );
}

/** Before anything else; the rest must not push distance and time off the first screen. */
const SAFETY: ReadonlySet<PlanWarning> = new Set<PlanWarning>([
  'mock_geometry',
  'motorway_unchecked',
  'motorcycle_profile_not_supported',
]);

const Warnings = ({ of }: { of: PlanWarning[] }) =>
  of.map((w) => (
    <Note key={w} testID={`warning-${w}`}>
      {WARNING_FA[w]}
    </Note>
  ));

function FuelAdvice({
  plan,
  range,
  stops,
}: {
  plan: NonNullable<TripPlan['fuel']>;
  range: ReturnType<typeof fuelRange>;
  stops: ReturnType<typeof planFuelStops>;
}) {
  const look = useStyles();
  return (
    <>
      {stops.stops.map((s) => {
        const station = plan.stations.find((x) => x.id === s.id);
        return (
          <View key={s.id} style={look.stop} testID={`fuel-stop-${s.id}`}>
            <Txt as="h2">{station?.name}</Txt>
            <Txt>
              کیلومتر {formatNumberFa(Math.round(s.atM / 1000))} · حدود {formatDecimalFa(s.fillL)}{' '}
              لیتر بزن · {formatDecimalFa(s.detourM / 1000)} کیلومتر راه اضافه (تخمینی)
            </Txt>
            {!station?.fuelTypes.length && (
              <Txt tone="muted">نوع سوخت معلوم نیست. قبلش زنگ بزن.</Txt>
            )}
          </View>
        );
      })}
      {stops.feasible ? (
        stops.stops.length === 0 && (
          <Txt testID="fuel-after">
            نیازی به بنزین زدن نیست. بعد از مسیر هم حدود{' '}
            {formatNumberFa(Math.floor(range.kmAfterRoute))} کیلومتر تا ذخیره داری.
          </Txt>
        )
      ) : (
        <Note kind="danger" alert testID="fuel-problem">
          {stops.problem === 'start_below_reserve'
            ? 'بنزینت همین حالا از ذخیره کمتر است. اول بنزین بزن.'
            : `بعد از ${formatNumberFa(Math.floor((stops.reserveAtM ?? 0) / 1000))} کیلومتر به ذخیره می‌رسی و در داده‌های ما پمپ‌بنزین دیگری در دسترس نیست. از محلی‌ها بپرس یا بنزین همراه ببر.`}
        </Note>
      )}
    </>
  );
}

function WeatherAge({ fetchedAt }: { fetchedAt: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return (
    <Txt tone="muted" testID="weather-age">
      پیش‌بینی {agoFa(fetchedAt, now)} گرفته شده است.
    </Txt>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <Txt as="h2" accessibilityRole="header">
        {title}
      </Txt>
      {children}
    </Card>
  );
}

const useStyles = themed((c) => ({
  root: { gap: space[3] },
  row: { flexDirection: 'row', gap: space[2] },
  alternative: { flex: 1 },
  stop: {
    gap: space[0],
    paddingStart: space[2],
    borderStartWidth: 3,
    borderColor: c.success,
  },
}));
