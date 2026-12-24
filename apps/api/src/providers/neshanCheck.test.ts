import { describe, expect, it } from 'vitest';
import { fakeFetch, neshanRoute, neshanStandIn } from './contracts/standins';
import { checkNeshan, reportText } from './neshanCheck';

const KEY = 'service.s3cret';
const A = { lat: 35.7, lon: 51.4 };
const B = { lat: 35.8, lon: 51.0 };

describe('Neshan live check', () => {
  it('covers search, reverse and routing, and records every answer without the key', async () => {
    const r = await checkNeshan(KEY, neshanStandIn());
    expect(new Set(r.calls.map((c) => c.service))).toEqual(
      new Set(['search', 'reverse', 'direction']),
    );
    expect(r).toMatchObject({
      reachable: true,
      motorcycleAccepted: true,
      alternatives: true,
      errorRate: 0,
    });
    expect(r.calls.every((c) => c.status === 200 && c.body !== null && c.ms >= 0)).toBe(true);
    expect(JSON.stringify(r) + reportText(r)).not.toContain('s3cret');
  });

  it('a refused motorcycle type is reported, and the car fallback still gives routes', async () => {
    const ok = neshanStandIn();
    const f = fakeFetch((url) =>
      url.searchParams.get('type') === 'motorcycle'
        ? Response.json({ message: 'type is not valid' }, { status: 400 })
        : ok(url),
    );
    const r = await checkNeshan(KEY, f);
    expect(r.motorcycleAccepted).toBe(false);
    expect(r.routes.length).toBeGreaterThan(0);
    // a refused parameter is an answer about the API, not an outage, but it is still counted
    expect(r.errorRate).toBeGreaterThan(0);
  });

  it('says which routes the آزادراه rule drops, and compares with the car profile', async () => {
    const ok = neshanStandIn();
    const f = fakeFetch((url) => {
      if (url.pathname !== '/v4/direction') return ok(url);
      const car = url.searchParams.get('type') === 'car';
      const name = car ? 'آزادراه تهران - کرج' : 'بزرگراه فتح';
      return { routes: [neshanRoute([[{ name, type: 'depart', points: [A, B] }]])] };
    });
    const r = await checkNeshan(KEY, f);
    const by = (type: string) => r.routes.filter((x) => x.type === type);
    expect(by('car').length).toBeGreaterThan(0);
    expect(by('car').every((x) => x.dropped && x.motorwayM > 1000)).toBe(true);
    expect(by('motorcycle').every((x) => !x.dropped && x.motorwayM === 0)).toBe(true);
    expect(r.alternatives).toBe(false);
    expect(reportText(r)).toMatch(/آزادراه تهران - کرج/);
  });

  it('stops after the first call when nothing answers', async () => {
    const f = fakeFetch(() => {
      throw new TypeError('fetch failed');
    });
    const r = await checkNeshan(KEY, f);
    expect(r.reachable).toBe(false);
    expect(f.calls).toHaveLength(1);
    expect(r.motorcycleAccepted).toBeNull();
    expect(reportText(r)).toMatch(/not reachable/i);
  });

  it('a bad key stops it too, and is named as such', async () => {
    const f = fakeFetch(() => Response.json({ message: 'KeyNotFound' }, { status: 480 }));
    const r = await checkNeshan(KEY, f);
    expect(f.calls).toHaveLength(1);
    expect(r).toMatchObject({ reachable: true, keyRefused: true, motorcycleAccepted: null });
    expect(reportText(r)).toMatch(/key refused.*480/i);
  });
});
