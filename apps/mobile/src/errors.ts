import { errorCodeFa, toPersianDigits } from '@ride/shared';
import { ApiError } from './api/client';

/** Map API error codes to short, natural Persian messages. */
export function errorFa(e: unknown): string {
  if (!(e instanceof ApiError)) return errorCodeFa(undefined);
  return e.code === 'rate_limited' && e.retryAfterS
    ? `کمی صبر کن (${toPersianDigits(e.retryAfterS)} ثانیه) و دوباره امتحان کن.`
    : errorCodeFa(e.code);
}
