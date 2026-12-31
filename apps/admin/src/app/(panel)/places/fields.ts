/** Persian labels for the place editor. */
export const FUEL_FA = {
  regular: 'بنزین معمولی',
  super: 'بنزین سوپر',
  cng: 'CNG',
  diesel: 'گازوئیل',
} as const;

export const SOURCE_FA: Record<string, string> = {
  osm: 'OSM',
  admin: 'ادمین',
  seed: 'نمونه',
  user: 'کاربر',
};

export const PRICE_FA = ['', 'ارزان', 'متوسط', 'گران', 'خیلی گران'] as const;

export const MODERATION_FA = {
  pending: 'در انتظار بررسی',
  approved: 'تأییدشده',
  rejected: 'ردشده',
} as const;

export const MODERATION_TONE = { pending: 'waiting', approved: 'good', rejected: 'bad' } as const;

/** Map an API place error code to a sentence an editor understands. */
export function placeErrorFa(code: string): string {
  switch (code) {
    case 'insufficient_role':
      return 'نقش شما اجازه‌ی این کار را ندارد.';
    case 'verified_requires_tested_note':
      return 'برای نشان «تأییدشده» یادداشت تجربه‌ی خودمان لازم است.';
    case 'lat_lon_together':
      return 'عرض و طول جغرافیایی را با هم تغییر بده.';
    case 'category_in_use':
      return 'این دسته مکان دارد و حذف‌شدنی نیست.';
    case 'already_exists':
      return 'دسته‌ای با همین کلید وجود دارد.';
    case 'unsupported_image':
      return 'فقط عکس JPEG، PNG، WebP یا AVIF.';
    case 'photo_too_large':
      return 'حجم عکس بیشتر از ۱۰ مگابایت است.';
    case 'file_required':
      return 'یک فایل عکس انتخاب کن.';
    default:
      return `خطا: ${code}`;
  }
}
