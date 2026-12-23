const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** Latin 0-9 → Persian ۰-۹. Other characters untouched. */
export function toPersianDigits(input: string | number): string {
  return String(input).replace(/[0-9]/g, (d) => FA_DIGITS[Number(d)]!);
}

/** Persian ۰-۹ and Arabic-Indic ٠-٩ → Latin 0-9. Use on every user input before parsing. */
export function toLatinDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));
}

export interface FormatNumberFaOptions {
  /** Fixed number of fraction digits. Default 0. */
  fractionDigits?: number;
  /** Group thousands with «٬». Default true. */
  grouping?: boolean;
}

/**
 * Format a number for Persian UI without relying on Intl (Hermes' Intl support varies by device).
 * Decimal separator «٫» (U+066B), thousands separator «٬» (U+066C).
 */
export function formatNumberFa(value: number, opts: FormatNumberFaOptions = {}): string {
  if (!Number.isFinite(value)) return '—';
  const { fractionDigits = 0, grouping = true } = opts;
  const negative = value < 0;
  const fixed = Math.abs(value).toFixed(fractionDigits);
  const [intPart = '0', fracPart] = fixed.split('.');
  const grouped = grouping ? intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '٬') : intPart;
  const body = fracPart ? `${grouped}٫${fracPart}` : grouped;
  // U+2212 minus would be typographically nicer but breaks copy/paste into forms; keep ASCII-ish.
  return toPersianDigits(negative && Number(fixed) !== 0 ? `-${body}` : body);
}

/** At most one decimal, and none when it would be zero: «۵٫۵» but «۶». */
export function formatDecimalFa(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return formatNumberFa(rounded, { fractionDigits: Number.isInteger(rounded) ? 0 : 1 });
}
