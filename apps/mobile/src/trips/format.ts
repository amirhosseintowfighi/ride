import { kmFa, formatDecimalFa, formatNumberFa, type SavedTrip, type TripPlan } from '@ride/shared';

export { durationFa, FACTOR_FA, kmFa, ratingFa, WARNING_FA } from '@ride/shared';

/** While riding: «۳۴۰ متر», «۲٫۴ کیلومتر», «۱۰۷ کیلومتر» */
export function nearFa(m: number): string {
  if (m < 995) return `${formatNumberFa(Math.round(m / 10) * 10)} متر`;
  return m < 9950 ? `${formatDecimalFa(m / 1000)} کیلومتر` : kmFa(m);
}

export function eighthsFa(eighths: number): string {
  if (eighths >= 8) return 'پر';
  if (eighths <= 0) return 'خالی';
  return `${formatNumberFa(eighths)} از ${formatNumberFa(8)}`;
}

export function agoFa(iso: string, now = Date.now()): string {
  const min = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (min < 1) return 'همین الان';
  if (min < 60) return `${formatNumberFa(min)} دقیقه پیش`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${formatNumberFa(h)} ساعت پیش`;
  return `${formatNumberFa(Math.floor(h / 24))} روز پیش`;
}

export const peopleFa = (n: number) => `${formatNumberFa(n)} نفر`;

type Alert = NonNullable<TripPlan['weather']>['alerts'][number];
const n = (v: number) => formatNumberFa(Math.round(v));
export const ALERT_FA: Record<Alert['kind'], (worst: number) => string> = {
  gust: (v) => `باد تند تا ${n(v)} کیلومتر در ساعت`,
  rain: (v) => `احتمال بارش تا ${n(v)}٪`,
  ice: (v) => `سرما تا ${n(v)} درجه، خطر یخ`,
  heat: (v) => `گرما تا ${n(v)} درجه`,
  fog: (v) => `دید کم تا ${n(v)} متر`,
};

/** «ترجیح اعمال نشد», with where it would work; null when the preference was applied or not asked */
export function preferenceNoteFa(plan: SavedTrip['plan']): string | null {
  if (plan.preference === 'yes' || plan.preference === 'not_needed') return null;
  const { regions } = plan.roads;
  const where = regions.length
    ? `داده‌ی جاده فقط برای این‌ها داریم: ${regions.map((r) => r.nameFa).join('، ')}.`
    : 'هنوز برای هیچ استانی داده‌ی جاده نداریم.';
  return plan.preference === 'partly'
    ? `ترجیح اعمال نشد، جز جاده‌ی پیچ‌دار. ${where}`
    : `ترجیح اعمال نشد. ${where}`;
}
