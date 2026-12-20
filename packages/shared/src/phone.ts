import { z } from 'zod';
import { toLatinDigits } from './digits';

/**
 * Normalise an Iranian *mobile* number to E.164 (+989XXXXXXXXX).
 * Accepts Persian/Arabic digits, spaces, dashes, parentheses and the prefixes
 * 0098, +98, 98, 0, or none. Returns null for anything that is not a 9xx mobile number.
 * We deliberately do not validate operator prefixes (they change); only the 9 + 9 digits shape.
 */
export function normalizeIranMobile(input: string): string | null {
  const digits = toLatinDigits(input).replace(/[\s\-().]/g, '');
  const m = /^(?:\+98|0098|98|0)?(9\d{9})$/.exec(digits);
  return m ? `+98${m[1]}` : null;
}

/** +989121234567 → ۰۹۱۲ ۱۲۳ ۴۵۶۷ style local display (Latin digits; caller localises). */
export function formatIranMobileLocal(e164: string): string {
  const local = `0${e164.slice(3)}`;
  return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
}

export const iranMobileSchema = z.string().transform((v, ctx) => {
  const n = normalizeIranMobile(v);
  if (!n) {
    ctx.addIssue({ code: 'custom', message: 'invalid_iran_mobile' });
    return z.NEVER;
  }
  return n;
});
