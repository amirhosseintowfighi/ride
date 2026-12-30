import { formatDecimalFa, formatNumberFa, toPersianDigits } from './digits';
import type { Rating } from './places';
import type { PlanWarning, TripPlan } from './trips';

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

export const DAYS_FA: Record<string, string> = {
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
export function preferenceNoteFa(plan: TripPlan): string | null {
  if (plan.preference === 'yes' || plan.preference === 'not_needed') return null;
  const { regions } = plan.roads;
  const where = regions.length
    ? `داده‌ی جاده فقط برای این‌ها داریم: ${regions.map((r) => r.nameFa).join('، ')}.`
    : 'هنوز برای هیچ استانی داده‌ی جاده نداریم.';
  return plan.preference === 'partly'
    ? `ترجیح اعمال نشد، جز جاده‌ی پیچ‌دار. ${where}`
    : `ترجیح اعمال نشد. ${where}`;
}

/** What the API's error codes mean, in the app and on the web. */
export const ERRORS_FA: Record<string, string> = {
  network: 'اینترنت در دسترس نیست. دوباره امتحان کن.',
  rate_limited: 'درخواست زیاد بود. کمی صبر کن و دوباره امتحان کن.',
  depart_in_past: 'زمان حرکت گذشته است. زمان دیگری انتخاب کن.',
  invalid_code: 'کد درست نیست.',
  code_expired: 'کد منقضی شده. کد تازه بگیر.',
  too_many_attempts: 'تلاش‌ها زیاد شد. کد تازه بگیر.',
  account_banned: 'این حساب مسدود است.',
  account_suspended: 'این حساب موقتاً معلق است.',
  staff_account: 'این حساب مدیر است. اول باید مدیر کل نقشت را بردارد.',
  garage_full: 'گاراژ پر است (حداکثر ۱۰ موتور).',
  only_motorway_routes:
    'همه‌ی مسیرهای پیداشده از آزادراه می‌گذرد و موتور اجازه‌ی ورود ندارد. یک نقطه‌ی میانی اضافه کن.',
  routing_unavailable: 'سرویس مسیریابی جواب نداد. کمی بعد دوباره امتحان کن.',
  no_route: 'بین این نقطه‌ها راهی پیدا نشد.',
  route_too_short: 'این نقطه‌ها خیلی نزدیک هم هستند.',
  outside_iran: 'فعلاً فقط داخل ایران مسیر می‌سازیم.',
  plan_expired: 'این مسیر قدیمی شده. دوباره بسازش، بعد ذخیره کن.',
  too_many_trips: 'سفرهای ذخیره‌شده زیاد شده. یکی را حذف کن.',
  photo_too_large: 'عکس خیلی بزرگ است (حداکثر ۱۰ مگابایت).',
  unsupported_image: 'این عکس باز نشد. JPEG یا PNG انتخاب کن.',
  too_far: 'رأی فقط وقتی حساب می‌شود که نزدیک همان خطر باشی (تا یک کیلومتر).',
  own_hazard: 'این گزارش خودت است.',
  hazard_gone: 'این خطر دیگر روی نقشه نیست.',
  no_business: 'اول کسب‌وکارت را ثبت کن.',
  business_pending: 'کسب‌وکارت هنوز تأیید نشده. بعد از تأیید می‌شود.',
  business_rejected: 'کسب‌وکارت تأیید نشده. اول مشخصاتش را درست کن.',
  business_suspended: 'کسب‌وکارت تعلیق شده است.',
  business_approved: 'کسب‌وکارت تأیید شده و دیگر از اینجا عوض نمی‌شود.',
  not_your_place: 'این مکان به نام کسب‌وکار تو نیست.',
  claim_decided: 'این درخواست بررسی شده و دیگر عوض نمی‌شود.',
  too_many_claims: 'چند درخواست باز داری. صبر کن تا یکی بررسی شود.',
  place_disputed:
    'این مکان صاحب دارد، یا کس دیگری هم آن را خواسته. اگر مال توست، اعتراض بفرست تا بررسی کنیم.',
  too_many_photos: 'به این درخواست بیشتر از ۶ عکس نمی‌شود اضافه کرد.',
  emergency_place: 'بیمارستان و درمانگاه سپانسری نمی‌شود.',
  bad_start_day: 'روز شروع باید از امروز تا نود روز دیگر باشد.',
  start_passed: 'روز شروع گذشته. این پیش‌نویس را پاک کن و یکی دیگر بساز.',
  package_gone: 'این بسته دیگر فروخته نمی‌شود. یکی دیگر انتخاب کن.',
  too_many_drafts: 'پنج پیش‌نویس داری. اول یکی را پرداخت یا پاک کن.',
  already_sponsored: 'این مکان در این روزها نشان دارد. روز شروع را عوض کن.',
  region_full: 'در این منطقه برای این روزها جا نیست. روز شروع را عوض کن.',
  payment_off: 'پرداخت فعلاً ممکن نیست.',
  payment_unreachable: 'درگاه پرداخت جواب نمی‌دهد. پولی کم نشده. کمی بعد دوباره امتحان کن.',
  payment_unclear:
    'درگاه پرداخت جواب نمی‌دهد و هنوز نمی‌دانیم پول رسیده یا نه. دوباره پرداخت نکن؛ خودمان هم دوباره می‌پرسیم.',
  paused_by_staff: 'این کمپین را ما متوقف کرده‌ایم. دلیلش در همین صفحه است.',
  no_credit: 'روزی از این کمپین نمانده است.',
  credit_expired: 'مهلت استفاده از این روزها تمام شده است.',
  wrong_status: 'وضعیت این کمپین عوض شده. صفحه را تازه کن.',
  own_place: 'این مکان خودت است و نمی‌توانی به آن امتیاز بدهی.',
  not_found: 'پیدا نشد. شاید برداشته شده باشد.',
  validation_error: 'یکی از مقادیر نامعتبر است.',
};
export const errorCodeFa = (code: string | undefined) =>
  ERRORS_FA[code ?? ''] ?? 'مشکلی پیش آمد. دوباره امتحان کن.';

export const SETTLEMENT_FA = {
  city: 'شهر',
  town: 'شهر',
  village: 'روستا',
  hamlet: 'آبادی',
} as const;
