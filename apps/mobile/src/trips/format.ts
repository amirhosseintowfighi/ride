import {
  formatDecimalFa,
  formatNumberFa,
  type PlanWarning,
  type Rating,
  type SavedTrip,
  type TripPlan,
} from '@ride/shared';

export const kmFa = (m: number) => `${formatNumberFa(Math.round(m / 1000))} کیلومتر`;

/** While riding: «۳۴۰ متر», «۲٫۴ کیلومتر», «۱۰۷ کیلومتر» */
export function nearFa(m: number): string {
  if (m < 995) return `${formatNumberFa(Math.round(m / 10) * 10)} متر`;
  return m < 9950 ? `${formatDecimalFa(m / 1000)} کیلومتر` : kmFa(m);
}

export function durationFa(s: number): string {
  const minutes = Math.round(s / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? `${formatNumberFa(h)} ساعت` : '', m || !h ? `${formatNumberFa(m)} دقیقه` : '']
    .filter(Boolean)
    .join(' و ');
}

export function eighthsFa(eighths: number): string {
  if (eighths >= 8) return 'پر';
  if (eighths <= 0) return 'خالی';
  return `${formatNumberFa(eighths)} از ${formatNumberFa(8)}`;
}

/** «۴٫۵ از ۵ · ۱۲ نظر» */
export const ratingFa = (r: Rating | null) =>
  r
    ? `${formatDecimalFa(r.avg)} از ${formatNumberFa(5)} · ${formatNumberFa(r.count)} نظر`
    : 'هنوز امتیازی ندارد';

export function agoFa(iso: string, now = Date.now()): string {
  const min = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (min < 1) return 'همین الان';
  if (min < 60) return `${formatNumberFa(min)} دقیقه پیش`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${formatNumberFa(h)} ساعت پیش`;
  return `${formatNumberFa(Math.floor(h / 24))} روز پیش`;
}

export const peopleFa = (n: number) => `${formatNumberFa(n)} نفر`;

export const WARNING_FA: Record<PlanWarning, string> = {
  mock_geometry: 'مسیر نمایشی است و از جاده‌های واقعی نمی‌گذرد. با آن سفر نکن.',
  mock_elevation: 'ارتفاع‌ها نمایشی است، نه ارتفاع واقعی.',
  mock_weather: 'هوا نمایشی است، نه پیش‌بینی واقعی.',
  alternatives_not_supported: 'سرویس مسیریابی فقط یک مسیر داد.',
  avoid_unpaved_not_supported: 'سرویس مسیریابی «بدون خاکی» را نمی‌شناسد.',
  avoid_trunk_not_supported: 'سرویس مسیریابی «بدون بزرگراه» را نمی‌شناسد.',
  motorcycle_profile_not_supported: 'مسیر برای خودرو حساب شده، نه موتور. تابلوی آزادراه را ببین.',
  elevation_unavailable: 'ارتفاع مسیر در دسترس نبود. مصرف بنزین بدون سربالایی حساب شده است.',
  weather_unavailable: 'هوای مسیر در دسترس نبود.',
  weather_beyond_forecast: 'برای این زمان هنوز پیش‌بینی هوا نیست.',
  motorway_unchecked:
    'معلوم نیست این مسیر از آزادراه می‌گذرد یا نه. تابلوها را ببین و وارد آزادراه نشو.',
  surface_unknown: 'آسفالت یا خاکی بودن همه‌ی این مسیر را نمی‌دانیم.',
};

export const FACTOR_FA: Record<string, string> = {
  distance: 'مسافت',
  elevation: 'مجموع صعود',
  grade: 'شیب',
  curvature: 'پیچ',
  unpaved: 'خاکی',
  altitude: 'ارتفاع',
  remoteness: 'دوری از آبادی',
  season: 'فصل و هوا',
};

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
