import { describe, expect, it } from 'vitest';
import { openingHoursFa } from './format';
import { readHours, WEEK, writeHours } from './hours';

describe('opening hours in a form', () => {
  it.each([
    [['Sa', 'Su', 'Mo', 'Tu', 'We', 'Th'], 'Sa-Th 08:00-20:00'],
    [[...WEEK], 'Sa-Fr 08:00-20:00'],
    [['Sa', 'Su', 'We', 'Th', 'Fr'], 'Sa,Su,We-Fr 08:00-20:00'],
    [['Fr'], 'Fr 08:00-20:00'],
  ])('%j', (days, raw) => {
    expect(writeHours({ days, from: '08:00', to: '20:00' })).toBe(raw);
    expect(readHours(raw)).toEqual({ days, from: '08:00', to: '20:00' });
    expect(openingHoursFa(raw)).not.toBeNull();
  });
  it('reads what OSM writes', () => {
    expect(readHours('Mo-Su 07:00-22:00')?.days).toEqual([...WEEK]);
    expect(readHours('07:00-22:00')?.days).toEqual([...WEEK]);
    expect(readHours('Fr-Su 07:00-22:00')?.days).toEqual(['Sa', 'Su', 'Fr']);
  });
  it.each(['24/7', 'Sa 08:00-12:00,16:00-20:00', 'PH 08:00-12:00', 'Sa 08:00-12:00; Fr off', ''])(
    'leaves %j alone',
    (raw) => expect(readHours(raw)).toBeNull(),
  );
  it('is nothing without a day or a time', () => {
    expect(writeHours({ days: [], from: '08:00', to: '20:00' })).toBeNull();
    expect(writeHours({ days: ['Sa'], from: '', to: '20:00' })).toBeNull();
  });
});
