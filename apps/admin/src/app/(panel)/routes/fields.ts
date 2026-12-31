import { placeErrorFa } from '../places/fields';

export const STATUS_FA = {
  draft: 'پیش‌نویس',
  published: 'منتشرشده',
  archived: 'بایگانی‌شده',
} as const;

export const STATUS_TONE = { draft: 'draft', published: 'good', archived: 'off' } as const;

export const FACTOR_FA: Record<string, string> = {
  distance: 'مسافت',
  elevation: 'صعود',
  grade: 'شیب',
  curvature: 'پیچ',
  unpaved: 'خاکی',
  altitude: 'ارتفاع',
  remoteness: 'دوری از امکانات',
  season: 'فصل',
};

export function routeErrorFa(code: string): string {
  switch (code) {
    case 'route_needs_line':
      return 'اول خط مسیر را بکش یا از فایل GPX بخوان و ذخیره کن.';
    case 'route_uses_motorway':
      return 'این خط از آزادراه می‌گذرد. موتورسیکلت در آزادراه ممنوع است.';
    case 'route_was_published':
      return 'این مسیر منتشر شده و شاید نظر داشته باشد. به‌جای حذف، بایگانی‌اش کن.';
    case 'already_exists':
      return 'مسیری با همین نشانی انگلیسی وجود دارد.';
    case 'review_changed':
      return 'نویسنده بعد از باز شدن این صفحه نظرش را عوض کرده. صفحه را دوباره باز کن.';
    case 'not_found':
      return 'پیدا نشد. شاید حذف شده باشد.';
    default:
      return placeErrorFa(code);
  }
}
