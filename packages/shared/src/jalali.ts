import { isValidJalaaliDate, toGregorian, toJalaali } from 'jalaali-js';
import { toLatinDigits, toPersianDigits } from './digits';

/**
 * Iran has used a fixed UTC+03:30 offset since DST was abolished in 2022.
 * We use the fixed offset instead of Intl time zones because Hermes' tz data is not reliable
 * on all Android builds. See DECISIONS.md D-015.
 */
export const IRAN_UTC_OFFSET_MINUTES = 210;

export const JALALI_MONTHS_FA = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const;

/** 0 = Sunday … 6 = Saturday (JS getUTCDay order). */
export const WEEKDAYS_FA = [
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنجشنبه',
  'جمعه',
  'شنبه',
] as const;

export interface TehranDateParts {
  jy: number;
  jm: number; // 1-12
  jd: number;
  hour: number;
  minute: number;
  weekday: number; // 0 = Sunday
}

export function toTehranJalali(date: Date): TehranDateParts {
  const shifted = new Date(date.getTime() + IRAN_UTC_OFFSET_MINUTES * 60_000);
  const { jy, jm, jd } = toJalaali(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate(),
  );
  return {
    jy,
    jm,
    jd,
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    weekday: shifted.getUTCDay(),
  };
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** «۲۹ آذر ۱۴۰۵» */
export function formatJalaliDate(date: Date): string {
  const p = toTehranJalali(date);
  return toPersianDigits(`${p.jd} ${JALALI_MONTHS_FA[p.jm - 1]} ${p.jy}`);
}

/** «۱۴۰۵/۰۹/۲۹» */
export function formatJalaliNumeric(date: Date): string {
  const p = toTehranJalali(date);
  return toPersianDigits(`${p.jy}/${pad2(p.jm)}/${pad2(p.jd)}`);
}

/** «۱۴:۰۵» in Tehran time */
export function formatTehranTime(date: Date): string {
  const p = toTehranJalali(date);
  return toPersianDigits(`${pad2(p.hour)}:${pad2(p.minute)}`);
}

/** The day it is in Tehran, as an ISO day («2026-12-26»). */
export const tehranDay = (date: Date | number): string =>
  new Date(Number(date) + IRAN_UTC_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);

/**
 * «۱۴۰۵/۱۰/۰۵» (any digits) → «2026-12-26»; null when it isn't a day of these
 * two centuries (a Gregorian date typed by habit is refused, not read as the year 2026).
 */
export function parseJalaliDay(text: string): string | null {
  const m = /^(1[34]\d\d)[/-](\d{1,2})[/-](\d{1,2})$/.exec(toLatinDigits(text).trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (!isValidJalaaliDate(y, mo, d)) return null;
  const { gy, gm, gd } = toGregorian(y, mo, d);
  return `${gy}-${pad2(gm)}-${pad2(gd)}`;
}

/** «2026-12-26» → «۱۴۰۵/۱۰/۰۵» */
export const jalaliDayNumeric = (isoDay: string): string =>
  formatJalaliNumeric(new Date(`${isoDay}T08:00:00Z`));

/** The same day in the next Jalali year, twelve months on. 30 Esfand becomes the 29th. */
export function jalaliYearLater(isoDay: string): string {
  const [y, m, d] = isoDay.split('-').map(Number) as [number, number, number];
  const { jy, jm, jd } = toJalaali(y, m, d);
  const { gy, gm, gd } = toGregorian(jy + 1, jm, isValidJalaaliDate(jy + 1, jm, jd) ? jd : jd - 1);
  return `${gy}-${pad2(gm)}-${pad2(gd)}`;
}
