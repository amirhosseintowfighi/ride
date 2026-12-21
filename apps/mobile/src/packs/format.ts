import { formatNumberFa } from '@ride/shared';
import type { PackErrorCode } from './download';

export function formatBytesFa(bytes: number): string {
  const mb = bytes / 1_000_000;
  if (mb >= 1000) return `${formatNumberFa(mb / 1000, { fractionDigits: 1 })} گیگابایت`;
  if (mb >= 1) return `${formatNumberFa(mb, { fractionDigits: mb < 10 ? 1 : 0 })} مگابایت`;
  return `${formatNumberFa(Math.ceil(bytes / 1000))} کیلوبایت`;
}

export const packErrorFa: Record<PackErrorCode, string> = {
  network: 'اتصال قطع شد. هرچه دانلود شده مانده؛ وقتی آنتن داشتی ادامه بده.',
  superseded: 'نسخه‌ی تازه‌ای از این نقشه آمده. فهرست را به‌روز کن و دوباره دانلود کن.',
  server: 'سرور جواب درستی نداد. کمی بعد دوباره امتحان کن.',
  corrupt: 'فایل سالم نرسید و پاک شد. دوباره دانلود کن.',
  no_space: 'حافظه‌ی گوشی کافی نیست. کمی جا باز کن.',
};
