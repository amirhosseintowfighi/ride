import { toPersianDigits } from '@ride/shared';
import { ApiError } from './api/client';

/** Map API error codes to short, natural Persian messages. */
export function errorFa(e: unknown): string {
  if (e instanceof ApiError) {
    switch (e.code) {
      case 'network':
        return 'اینترنت در دسترس نیست. دوباره امتحان کن.';
      case 'rate_limited':
        return e.retryAfterS
          ? `کمی صبر کن (${toPersianDigits(e.retryAfterS)} ثانیه) و دوباره امتحان کن.`
          : 'درخواست زیاد بود. کمی صبر کن.';
      case 'invalid_code':
        return 'کد درست نیست.';
      case 'code_expired':
        return 'کد منقضی شده. کد تازه بگیر.';
      case 'too_many_attempts':
        return 'تلاش‌ها زیاد شد. کد تازه بگیر.';
      case 'account_banned':
        return 'این حساب مسدود است.';
      case 'account_suspended':
        return 'این حساب موقتاً معلق است.';
      case 'garage_full':
        return 'گاراژ پر است (حداکثر ۱۰ موتور).';
      case 'validation_error':
        return 'یکی از مقادیر نامعتبر است.';
    }
  }
  return 'مشکلی پیش آمد. دوباره امتحان کن.';
}
