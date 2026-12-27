import { formatNumberFa, tehranDay } from '@ride/shared';

export const countsFa = (n: { views: number; clicks: number }) =>
  `${formatNumberFa(n.views)} بار دیده شد · ${formatNumberFa(n.clicks)} بار باز شد`;

export function periodFa(p: { startsOn: string; endsOn: string }): string {
  const today = tehranDay(Date.now());
  if (today < p.startsOn) return 'هنوز شروع نشده';
  return today > p.endsOn ? 'تمام شده' : 'در حال نمایش';
}
