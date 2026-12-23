/**
 * Every sound the voice guide can make: file name (without extension) → what it says.
 * A recording of one of them is a file `<name>.m4a` in apps/mobile/assets/voice; no code changes.
 * docs/voice-script.md lists the same table for the speaker, and a test keeps them equal.
 */
export const PHRASES = {
  'in-2km': 'دو کیلومتر دیگر',
  'in-1km': 'یک کیلومتر دیگر',
  'in-500m': 'پانصد متر دیگر',
  'in-200m': 'دویست متر دیگر',

  'turn-right': 'به راست بپیچید',
  'turn-left': 'به چپ بپیچید',
  'slight-right': 'کمی به راست بروید',
  'slight-left': 'کمی به چپ بروید',
  'sharp-right': 'تند به راست بپیچید',
  'sharp-left': 'تند به چپ بپیچید',
  uturn: 'دور بزنید',
  straight: 'مستقیم بروید',
  'keep-right': 'سمت راست را بگیرید',
  'keep-left': 'سمت چپ را بگیرید',
  merge: 'وارد جاده‌ی اصلی شوید',
  roundabout: 'وارد میدان شوید',
  'exit-1': 'از خروجی اول خارج شوید',
  'exit-2': 'از خروجی دوم خارج شوید',
  'exit-3': 'از خروجی سوم خارج شوید',
  'exit-4': 'از خروجی چهارم خارج شوید',
  'exit-5': 'از خروجی پنجم خارج شوید',
  'exit-6': 'از خروجی ششم خارج شوید',
  'check-map': 'مسیر را روی نقشه ببینید',
  then: 'و بعد',

  'stop-soon': 'به توقف می‌رسید',
  'stop-reached': 'به توقف رسیدید',
  'arrive-soon': 'به مقصد می‌رسید',
  arrived: 'به مقصد رسیدید',

  start: 'مسیریابی شروع شد',
  continue: 'ادامه دهید',
  km: 'کیلومتر',
  m: 'متر',

  'go-to-route': 'به طرف مسیر بروید',
  'off-route': 'از مسیر خارج شدید',
  'wrong-way': 'خلاف جهت مسیر می‌روید',
  'back-on-route': 'به مسیر برگشتید',
  'return-to-route': 'به مسیر برگردید',
  'route-ahead': 'مسیر روبه‌روی شماست',
  'route-right': 'مسیر سمت راست شماست',
  'route-left': 'مسیر سمت چپ شماست',
  'route-behind': 'مسیر پشت سر شماست',
  rerouting: 'مسیر جدید حساب می‌شود',
  rerouted: 'مسیر جدید آماده است',
  'reroute-failed': 'مسیر جدید پیدا نشد',
  'reroute-offline': 'مسیریابی جدید آفلاین در دسترس نیست',
  'gps-lost': 'موقعیت شما پیدا نیست',
  'gps-found': 'موقعیت شما پیدا شد',
} as const;

const ONES = [
  ...['یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه', 'ده'],
  ...['یازده', 'دوازده', 'سیزده', 'چهارده', 'پانزده', 'شانزده', 'هفده', 'هجده', 'نوزده'],
];
const TENS = ['بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود'];
const HUNDREDS = ['صد', 'دویست', 'سیصد', 'چهارصد', 'پانصد', 'ششصد', 'هفتصد', 'هشتصد', 'نهصد'];

/** Persian numbers are said part by part with «و»: صد و بیست و پنج */
export const NUMBER_WORDS: Readonly<Record<string, string>> = Object.fromEntries([
  ...ONES.map((w, i) => [`n-${i + 1}`, w]),
  ...TENS.map((w, i) => [`n-${(i + 2) * 10}`, w]),
  ...HUNDREDS.map((w, i) => [`n-${(i + 1) * 100}`, w]),
  ['n-1000', 'هزار'],
  ['n-and', 'و'],
]);

export type ClipId = keyof typeof PHRASES | `n-${string}`;

export const clipText = (id: ClipId): string =>
  (PHRASES as Record<string, string>)[id] ?? NUMBER_WORDS[id] ?? '';

/** Whole numbers from 1 to 1,999. */
export function numberClips(n: number): ClipId[] {
  if (!Number.isInteger(n) || n < 1 || n > 1999) throw new RangeError(`no words for ${n}`);
  const parts: number[] = [];
  if (n >= 1000) parts.push(1000);
  const h = Math.floor((n % 1000) / 100) * 100;
  if (h) parts.push(h);
  const rest = n % 100;
  if (rest >= 20) {
    parts.push(rest - (rest % 10));
    if (rest % 10) parts.push(rest % 10);
  } else if (rest) parts.push(rest);
  return parts.flatMap((p, i): ClipId[] => (i ? ['n-and', `n-${p}`] : [`n-${p}`]));
}

/** The nearest distance worth saying: 50 m steps, then 100 m, then whole kilometres. */
export function distanceClips(m: number): ClipId[] {
  if (m >= 950) return [...numberClips(Math.min(1999, Math.max(1, Math.round(m / 1000)))), 'km'];
  const step = m < 300 ? 50 : 100;
  return [...numberClips(Math.max(50, Math.round(m / step) * step)), 'm'];
}
