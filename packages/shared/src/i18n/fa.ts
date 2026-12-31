/**
 * Persian UI strings — the source of truth. Written for riders, not translated from English.
 * Keep ride-mode strings ≤ 3 words. Placeholders use {name}.
 * Glossary (PLAN §11): باک، ذخیره، زین، خاکی، آسفالت، پیچ، گردنه، آفرود، کمربندی، پمپ‌بنزین، بار، ترک‌نشین
 */
export const fa = {
  'app.name': 'رکاب',
  'app.tagline': 'مسیریاب موتورسواران ماجراجو',

  'common.ok': 'تأیید',
  'common.cancel': 'انصراف',
  'common.retry': 'تلاش دوباره',
  'common.save': 'ذخیره',
  'common.loading': 'یک لحظه…',
  'common.offline': 'آفلاین هستی',
  'common.sampleBadge': 'نمونه',
  'common.estimateBadge': 'تخمینی',

  /** only in the test build for phones and on its web pages, beside everything made up (D-070) */
  'preview.mark': 'نسخهٔ آزمایشی — دادهٔ نمایشی',

  'units.km': '{value} کیلومتر',
  'units.m': '{value} متر',
  'units.kmh': '{value} کیلومتر بر ساعت',
  'units.liters': '{value} لیتر',
  'units.lPer100': '{value} لیتر در صد کیلومتر',

  'fuel.tank': 'باک',
  'fuel.reserve': 'ذخیره',
  'fuel.rangeLeft': 'حدود {km} کیلومتر دیگر بنزین داری',
  'fuel.reserveWarning': 'بنزین به ذخیره رسید',
  'fuel.uncalibrated': 'کالیبره نشده',
  'fuel.engineeringEstimate': 'تخمین مهندسی',

  'route.surface.paved': 'آسفالت',
  'route.surface.unpaved': 'خاکی',
  'route.avoidHighways': 'بدون بزرگراه',
  'route.allowUnpaved': 'خاکی مجاز',
  'route.preferCurvy': 'ترجیح جاده‌ی پیچ‌دار',

  'nav.offlineRerouteUnavailable': 'مسیریابی جدید آفلاین در دسترس نیست',
  'nav.rerouteQueued': 'وقتی آنلاین شدی، ادامه‌ی مسیر را می‌سازیم',

  'safety.sos': 'کمک',
  'safety.sendSms': 'پیامک به همراه‌ها',

  'health.title': 'وضعیت سرویس',
  'health.ok': 'همه‌چیز سالم است',
  'health.degraded': 'بعضی سرویس‌ها در دسترس نیستند',
} as const;

export type MessageKey = keyof typeof fa;
