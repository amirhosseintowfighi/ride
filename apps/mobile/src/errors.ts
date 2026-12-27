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
      case 'staff_account':
        return 'این حساب مدیر است. اول باید مدیر کل نقشت را بردارد.';
      case 'garage_full':
        return 'گاراژ پر است (حداکثر ۱۰ موتور).';
      case 'only_motorway_routes':
        return 'همه‌ی مسیرهای پیداشده از آزادراه می‌گذرد و موتور اجازه‌ی ورود ندارد. یک نقطه‌ی میانی اضافه کن.';
      case 'routing_unavailable':
        return 'سرویس مسیریابی جواب نداد. کمی بعد دوباره امتحان کن.';
      case 'no_route':
        return 'بین این نقطه‌ها راهی پیدا نشد.';
      case 'route_too_short':
        return 'این نقطه‌ها خیلی نزدیک هم هستند.';
      case 'outside_iran':
        return 'فعلاً فقط داخل ایران مسیر می‌سازیم.';
      case 'plan_expired':
        return 'این مسیر قدیمی شده. دوباره بسازش، بعد ذخیره کن.';
      case 'too_many_trips':
        return 'سفرهای ذخیره‌شده زیاد شده. یکی را حذف کن.';
      case 'photo_too_large':
        return 'عکس خیلی بزرگ است (حداکثر ۱۰ مگابایت).';
      case 'unsupported_image':
        return 'این عکس باز نشد. JPEG یا PNG انتخاب کن.';
      case 'too_far':
        return 'رأی فقط وقتی حساب می‌شود که نزدیک همان خطر باشی (تا یک کیلومتر).';
      case 'own_hazard':
        return 'این گزارش خودت است.';
      case 'hazard_gone':
        return 'این خطر دیگر روی نقشه نیست.';
      case 'not_found':
        return 'پیدا نشد. شاید برداشته شده باشد.';
      case 'validation_error':
        return 'یکی از مقادیر نامعتبر است.';
    }
  }
  return 'مشکلی پیش آمد. دوباره امتحان کن.';
}
