import { formatDecimalFa, formatNumberFa, toPersianDigits } from './digits';
import type { Rating } from './places';
import type { PlanWarning } from './trips';

export const kmFa = (m: number) => `${formatNumberFa(Math.round(m / 1000))} کیلومتر`;

export function durationFa(s: number): string {
  const minutes = Math.round(s / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? `${formatNumberFa(h)} ساعت` : '', m || !h ? `${formatNumberFa(m)} دقیقه` : '']
    .filter(Boolean)
    .join(' و ');
}

/** «۴٫۵ از ۵ · ۱۲ نظر» */
export const ratingFa = (r: Rating | null) =>
  r
    ? `${formatDecimalFa(r.avg)} از ${formatNumberFa(5)} · ${formatNumberFa(r.count)} نظر`
    : 'هنوز امتیازی ندارد';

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

export const FUEL_FA: Record<string, string> = {
  regular: 'معمولی',
  super: 'سوپر',
  cng: 'گاز (CNG)',
  diesel: 'گازوئیل',
};

const DAYS_FA: Record<string, string> = {
  Mo: 'دوشنبه',
  Tu: 'سه‌شنبه',
  We: 'چهارشنبه',
  Th: 'پنجشنبه',
  Fr: 'جمعه',
  Sa: 'شنبه',
  Su: 'یکشنبه',
  PH: 'تعطیلات رسمی',
};

/**
 * OSM opening hours in Persian, a line per rule. Only the common forms; null when any part is
 * something else, and the page then shows the original instead of guessing.
 */
export function openingHoursFa(raw: string): string[] | null {
  if (raw.trim() === '24/7') return ['شبانه‌روزی'];
  const out: string[] = [];
  for (const rule of raw.split(';').map((r) => r.trim())) {
    if (!rule) continue;
    const m =
      /^(?:([A-Z][A-Za-z,\- ]*?)\s+)?(off|closed|\d\d:\d\d-\d\d:\d\d(?:\s*,\s*\d\d:\d\d-\d\d:\d\d)*)$/.exec(
        rule,
      );
    if (!m) return null;
    const days = (m[1] ?? 'Mo-Su').replace(/\s/g, '').split(',');
    const names: string[] = [];
    for (const d of days) {
      const [from, to, extra] = d.split('-');
      if (extra !== undefined || !DAYS_FA[from!] || (to !== undefined && !DAYS_FA[to])) return null;
      const all = d === 'Mo-Su' || d === 'Sa-Fr';
      names.push(all ? 'هر روز' : to ? `${DAYS_FA[from!]} تا ${DAYS_FA[to]}` : DAYS_FA[from!]!);
    }
    const times = /^\d/.test(m[2]!)
      ? m[2]!
          .split(',')
          .map((t) => t.trim().split('-').join(' تا '))
          .join(' و ')
      : 'تعطیل';
    out.push(`${names.join('، ')}: ${toPersianDigits(times)}`);
  }
  return out.length ? out : null;
}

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
