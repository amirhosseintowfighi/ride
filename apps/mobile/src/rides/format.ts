import type { RideFuel } from '@ride/ride';
import { formatDecimalFa, formatNumberFa } from '@ride/shared';
import { kmFa } from '../trips/format';

/** «۴۸۰ متر», «۳۲٫۵ کیلومتر», «۲۱۴ کیلومتر» */
export function kmExactFa(m: number): string {
  if (m < 995) return `${formatNumberFa(Math.round(m / 10) * 10)} متر`;
  return m < 99_950 ? `${formatDecimalFa(m / 1000)} کیلومتر` : kmFa(m);
}
/** «۱:۰۵:۰۹», the way a watch shows it */
export function clockFa(s: number): string {
  const two = (n: number) => formatNumberFa(n, { grouping: false }).padStart(2, '۰');
  const [h, m, sec] = [Math.floor(s / 3600), Math.floor(s / 60) % 60, Math.floor(s) % 60];
  return h ? `${formatNumberFa(h)}:${two(m)}:${two(sec)}` : `${two(m)}:${two(sec)}`;
}
export const kphFa = (v: number | null) => (v === null ? '—' : formatNumberFa(v));
export const fuelRangeFa = (f: RideFuel) =>
  `${formatDecimalFa(f.lowL)} تا ${formatDecimalFa(f.highL)} لیتر`;
export const calibrationFa = (calibrated: boolean) =>
  calibrated ? 'کالیبره با بنزین زدن‌های خودت' : 'کالیبره نشده';
