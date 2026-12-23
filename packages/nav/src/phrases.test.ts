import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { clipText, distanceClips, NUMBER_WORDS, numberClips, PHRASES, type ClipId } from './clips';
import { actionFor, sentence } from './phrases';

const say = (type: string, turnDeg?: number, exit?: number) => {
  const a = actionFor({
    type,
    atM: 0,
    ...(turnDeg !== undefined && { turnDeg }),
    ...(exit && { exit }),
  });
  return a && sentence(a.now);
};

describe('maneuver → Persian', () => {
  it.each([
    [19, null],
    [-19, null],
    [20, 'کمی به راست بروید'],
    [-20, 'کمی به چپ بروید'],
    [44, 'کمی به راست بروید'],
    [45, 'به راست بپیچید'],
    [-90, 'به چپ بپیچید'],
    [120, 'به راست بپیچید'],
    [121, 'تند به راست بپیچید'],
    [-150, 'تند به چپ بپیچید'],
    [165, 'دور بزنید'],
    [-180, 'دور بزنید'],
  ])('a turn of %s° → %s', (deg, text) => expect(say('turn', deg)).toBe(text));

  it.each([
    ['fork', 12, 'سمت راست را بگیرید'],
    ['fork', -8, 'سمت چپ را بگیرید'],
    ['fork', 0, 'مستقیم بروید'],
    ['merge', -15, 'وارد جاده‌ی اصلی شوید'],
    ['uturn', undefined, 'دور بزنید'],
    ['arrive', undefined, 'به مقصد رسیدید'],
    ['waypoint', 10, 'به توقف رسیدید'],
    ['depart', undefined, null],
    ['continue', 50, null],
  ])('%s %s → %s', (type, deg, text) => expect(say(type, deg)).toBe(text));

  it('never guesses: no angle, no exit number or an unknown type points to the map', () => {
    expect(say('turn')).toBe('مسیر را روی نقشه ببینید');
    expect(say('fork')).toBe('مسیر را روی نقشه ببینید');
    expect(say('ferry', 90)).toBe('مسیر را روی نقشه ببینید');
    expect(say('roundabout', 90)).toBe('وارد میدان شوید، مسیر را روی نقشه ببینید');
    expect(say('roundabout', 90, 9)).toBe('وارد میدان شوید، مسیر را روی نقشه ببینید');
    expect(say('roundabout', 90, 2)).toBe('وارد میدان شوید، از خروجی دوم خارج شوید');
  });
});

describe('numbers and distances', () => {
  it.each([
    [1, 'یک'],
    [10, 'ده'],
    [19, 'نوزده'],
    [20, 'بیست'],
    [21, 'بیست و یک'],
    [100, 'صد'],
    [107, 'صد و هفت'],
    [125, 'صد و بیست و پنج'],
    [999, 'نهصد و نود و نه'],
    [1000, 'هزار'],
    [1999, 'هزار و نهصد و نود و نه'],
  ])('%s → %s', (n, text) => expect(sentence(numberClips(n))).toBe(text));
  it.each([0, -1, 1.5, 2000, NaN])('%s has no words', (n) =>
    expect(() => numberClips(n)).toThrow(RangeError),
  );
  it('every number is made of clips that exist, and different numbers sound different', () => {
    const all = Array.from({ length: 1999 }, (_, i) => numberClips(i + 1));
    expect(all.flat().every((c) => clipText(c) !== '')).toBe(true);
    expect(new Set(all.map((c) => sentence(c))).size).toBe(1999);
  });
  it.each([
    [0, 'پنجاه متر'],
    [74, 'پنجاه متر'],
    [130, 'صد و پنجاه متر'],
    [340, 'سیصد متر'],
    [949, 'نهصد متر'],
    [950, 'یک کیلومتر'],
    [1499, 'یک کیلومتر'],
    [107_429, 'صد و هفت کیلومتر'],
  ])('%s m → %s', (m, text) => expect(sentence(distanceClips(m))).toBe(text));
});

describe('sentences', () => {
  it.each<[ClipId[], string]>([
    [['in-500m', 'turn-right'], 'پانصد متر دیگر، به راست بپیچید'],
    [['turn-right', 'then', 'turn-left'], 'به راست بپیچید و بعد به چپ بپیچید'],
    [['n-12', 'km', 'continue'], 'دوازده کیلومتر ادامه دهید'],
    [['route-right', 'n-300', 'm'], 'مسیر سمت راست شماست، سیصد متر'],
    [[], ''],
  ])('%j', (clips, text) => expect(sentence(clips)).toBe(text));
});

describe('docs/voice-script.md', () => {
  const file = new URL('../../../docs/voice-script.md', import.meta.url);
  it('lists every clip with exactly these words, and nothing else', () => {
    expect(existsSync(file)).toBe(true);
    const rows = [...readFileSync(file, 'utf8').matchAll(/^\| `([\w-]+)\.m4a` +\| (.+?) +\|/gm)];
    expect(Object.fromEntries(rows.map((r) => [r[1], r[2]]))).toEqual({
      ...PHRASES,
      ...NUMBER_WORDS,
    });
    expect(rows).toHaveLength(Object.keys(PHRASES).length + Object.keys(NUMBER_WORDS).length);
  });
});
