import { formatJalaliDate, formatNumberFa } from '@ride/shared';

export const toman = (n: number) => `${formatNumberFa(n)} تومان`;
export const periodFa = (c: { startsOn: string; endsOn: string }) =>
  `از ${formatJalaliDate(new Date(c.startsOn))} تا ${formatJalaliDate(new Date(c.endsOn))}`;
