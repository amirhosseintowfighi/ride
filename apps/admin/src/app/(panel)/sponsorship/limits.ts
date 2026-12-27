import type { Limits } from '@ride/shared';

export const LIMITS_FA: Record<keyof Limits, { label: string; hint: string }> = {
  maxPerAnswer: {
    label: 'نشان در هر فهرست یا نمای نقشه (تا ۲۰)',
    hint: 'بقیه نتیجه‌ی معمولی‌اند و نوبتشان روز دیگر می‌رسد',
  },
  maxInTop3: {
    label: 'نشان در سه نتیجه‌ی اول (تا ۳)',
    hint: 'جای نتیجه‌ها عوض نمی‌شود، فقط نشان بقیه دیده نمی‌شود',
  },
  maxPerRegion: {
    label: 'کمپین هم‌زمان در هر منطقه (تا ۱۰۰۰)',
    hint: 'جاهایی که منطقه‌شان را نداریم با هم یک منطقه حساب می‌شوند',
  },
  maxOpenClaims: {
    label: 'درخواست باز برای هر کسب‌وکار (تا ۵۰)',
    hint: 'درخواست مکان تازه، مدیریت مکان و تغییر مشخصات',
  },
  visitorPlansPer10Min: {
    label: 'برنامه‌ریزی بدون حساب، هر نشانی IP در ۱۰ دقیقه (تا ۱۰۰۰)',
    hint: 'هر برنامه از سرویس مسیریابی کم می‌کند',
  },
  visitorPlansPerHour: {
    label: 'برنامه‌ریزی بدون حساب، همه با هم در یک ساعت',
    hint: 'سقف کل، تا کسی نتواند سهمیه را تمام کند',
  },
};
