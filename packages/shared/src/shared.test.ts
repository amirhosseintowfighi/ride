import { describe, expect, it } from 'vitest';
import {
  ftsPrefixQuery,
  formatIranMobileLocal,
  formatJalaliDate,
  formatJalaliNumeric,
  formatDecimalFa,
  formatNumberFa,
  planCreditsFa,
  formatTehranTime,
  jalaliDayNumeric,
  parseJalaliDay,
  jalaliYearLater,
  tehranDay,
  iranMobileSchema,
  isInIranBbox,
  normalizeFa,
  normalizeIranMobile,
  t,
  toLatinDigits,
  toPersianDigits,
  toTehranJalali,
} from './index';

describe('planCreditsFa', () => {
  const real = {
    routing: 'neshan',
    elevation: 'open-meteo',
    weather: 'open-meteo',
    roadAttributes: 'postgis-osm',
  };
  const roads = { knownShare: 0.4, unpavedShare: null, trunkShare: null, regions: [] };
  it('names every real source, and none for mocks or unused road data', () => {
    expect(planCreditsFa({ providers: real, roads })).toHaveLength(4);
    const mock = { ...real, routing: 'mock', elevation: 'mock', weather: 'mock' };
    expect(planCreditsFa({ providers: mock, roads: { ...roads, knownShare: 0 } })).toEqual([]);
  });
});

describe('formatDecimalFa', () => {
  it('shows one decimal only when there is one', () => {
    expect([5.5, 6, 4.04, 4.96, 0, 1234.5].map(formatDecimalFa)).toEqual([
      '۵٫۵',
      '۶',
      '۴',
      '۵',
      '۰',
      '۱٬۲۳۴٫۵',
    ]);
  });
});

describe('digits', () => {
  it('round-trips Persian and Arabic-Indic digits', () => {
    expect(toPersianDigits('R1250GS 2026')).toBe('R۱۲۵۰GS ۲۰۲۶');
    expect(toLatinDigits('۰۹۱۲٣٤٥')).toBe('0912345');
  });
  it('formats numbers with Persian separators', () => {
    expect(formatNumberFa(1234567)).toBe('۱٬۲۳۴٬۵۶۷');
    expect(formatNumberFa(12.5, { fractionDigits: 1 })).toBe('۱۲٫۵');
    expect(formatNumberFa(-0.04, { fractionDigits: 1 })).toBe('۰٫۰');
    expect(formatNumberFa(-12)).toBe('-۱۲');
    expect(formatNumberFa(Number.NaN)).toBe('—');
  });
});

describe('normalizeFa', () => {
  it('folds Arabic letters, alef variants, ZWNJ and diacritics', () => {
    expect(normalizeFa('كيلومتر')).toBe(normalizeFa('کیلومتر'));
    expect(normalizeFa('آبعلی')).toBe('ابعلی');
    expect(normalizeFa('می\u200cروم')).toBe('می روم');
    expect(normalizeFa('مَسُوله')).toBe('مسوله');
    expect(normalizeFa('  جاده   ۵۹ ')).toBe('جاده 59');
    expect(normalizeFa('Chalus ROAD')).toBe('chalus road');
  });
});

describe('Iranian mobile numbers', () => {
  it.each([
    ['09121234567'],
    ['+989121234567'],
    ['00989121234567'],
    ['989121234567'],
    ['9121234567'],
    ['۰۹۱۲ ۱۲۳ ۴۵۶۷'],
    ['0912-123-4567'],
  ])('normalises %s', (input) => {
    expect(normalizeIranMobile(input)).toBe('+989121234567');
  });
  it.each([['02112345678'], ['0912123456'], ['091212345678'], ['+14155550100'], ['']])(
    'rejects %s',
    (input) => {
      expect(normalizeIranMobile(input)).toBeNull();
    },
  );
  it('zod schema transforms and rejects', () => {
    expect(iranMobileSchema.parse('۰۹۳۵۱۱۱۲۲۳۳')).toBe('+989351112233');
    expect(iranMobileSchema.safeParse('123').success).toBe(false);
  });
  it('formats local display', () => {
    expect(formatIranMobileLocal('+989121234567')).toBe('0912 123 4567');
  });
});

describe('Jalali (Tehran time, fixed +03:30)', () => {
  it('converts Nowruz 1405 correctly', () => {
    // 1 Farvardin 1405 = 2026-03-21
    const p = toTehranJalali(new Date('2026-03-21T08:00:00Z'));
    expect([p.jy, p.jm, p.jd]).toEqual([1405, 1, 1]);
  });
  it('handles the Tehran date boundary (UTC 20:30 = Tehran midnight)', () => {
    expect(formatJalaliNumeric(new Date('2026-12-20T20:29:00Z'))).toBe('۱۴۰۵/۰۹/۲۹');
    expect(formatJalaliNumeric(new Date('2026-12-20T20:30:00Z'))).toBe('۱۴۰۵/۰۹/۳۰');
  });
  it('formats long date and time', () => {
    const d = new Date('2026-12-20T10:35:00Z');
    expect(formatJalaliDate(d)).toBe('۲۹ آذر ۱۴۰۵');
    expect(formatTehranTime(d)).toBe('۱۴:۰۵');
  });
  it('reads a typed day back, and refuses one that is not in the calendar', () => {
    expect(parseJalaliDay('۱۴۰۵/۹/۲۹')).toBe('2026-12-20');
    expect(parseJalaliDay(' 1405-12-29 ')).toBe('2027-03-20');
    expect(parseJalaliDay('۱۴۰۵/۱۲/۳۰')).toBeNull(); // not a leap year
    expect(parseJalaliDay('2026-12-20')).toBeNull();
    expect(jalaliDayNumeric('2026-12-20')).toBe('۱۴۰۵/۰۹/۲۹');
    expect(tehranDay(new Date('2026-12-20T20:30:00Z'))).toBe('2026-12-21');
  });

  it('twelve months later is the same Jalali day', () => {
    expect(jalaliYearLater('2026-12-30')).toBe('2027-12-30'); // 9 Dey 1405 → 1406
    expect(jalaliYearLater('2025-03-20')).toBe('2026-03-20'); // 30 Esfand 1403, a leap year → 29
    expect(jalaliYearLater('2025-03-21')).toBe('2026-03-21'); // 1 Farvardin
  });
});

describe('i18n', () => {
  it('interpolates with Persian digits in fa', () => {
    expect(t('units.km', { value: 120 })).toBe('۱۲۰ کیلومتر');
  });
  it('falls back to fa for missing en keys', () => {
    expect(t('fuel.tank', {}, 'en')).toBe('باک');
    expect(t('common.ok', {}, 'en')).toBe('OK');
  });
  it('keeps unknown placeholders visible', () => {
    expect(t('units.km')).toBe('{value} کیلومتر');
  });
});

describe('geo', () => {
  it('Iran bbox sanity', () => {
    expect(isInIranBbox({ lat: 35.7, lon: 51.4 })).toBe(true); // Tehran
    expect(isInIranBbox({ lat: 48.85, lon: 2.35 })).toBe(false);
  });
});

describe('ftsPrefixQuery', () => {
  it('normalises Arabic letters and makes every word a required prefix', () => {
    expect(ftsPrefixQuery('ماسوله')).toBe('"ماسوله"*');
    expect(ftsPrefixQuery('  پمپ‌بنزين  كرج ')).toBe('"پمپ"* "بنزین"* "کرج"*');
  });
  it('drops FTS operators and quotes, returns null for nothing searchable', () => {
    expect(ftsPrefixQuery('"a" OR -b*')).toBe('"a"* "or"* "b"*');
    expect(ftsPrefixQuery(' ؟ ')).toBeNull();
  });
});
