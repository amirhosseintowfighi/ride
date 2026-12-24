import { lineLengthM } from '@ride/geo';
import { routeLineSchema, routeTagSchema, routeWaypoints } from '@ride/shared';
import { describe, expect, it } from 'vitest';
import { toPoints } from '../curated/evaluate';
import data from './routes.json' with { type: 'json' };
import { OSM_PLACE_SEED } from './places';
import { placeIdFor } from './seedPlaces';

const routes = data.routes as unknown as {
  slug: string;
  tags: string[];
  distanceM: number;
  elevation: { minM: number; maxM: number; gainM: number };
  line: [number, number][];
}[];

describe('seed routes', () => {
  it('has at least ten, each a valid line with known tags', () => {
    expect(routes.length).toBeGreaterThanOrEqual(10);
    expect(new Set(routes.map((r) => r.slug)).size).toBe(routes.length);
    for (const r of routes) {
      expect(() => routeLineSchema.parse(r.line)).not.toThrow();
      for (const t of r.tags) expect(() => routeTagSchema.parse(t)).not.toThrow();
    }
  });

  it.each(routes)('$slug is one unbroken road with believable numbers', (r) => {
    const points = toPoints(r.line);
    const jumps = points.slice(1).map((p, i) => lineLengthM([points[i]!, p]));
    // a straight without a bend this long doesn't exist on these roads: it would be a missing piece
    expect(Math.max(...jumps)).toBeLessThan(3000);
    expect(Math.abs(lineLengthM(points) - r.distanceM) / r.distanceM).toBeLessThan(0.01);
    expect(r.elevation.minM).toBeGreaterThan(-35); // the Caspian shore is at -28 m
    expect(r.elevation.maxM).toBeLessThan(3000);
    expect(r.elevation.gainM).toBeGreaterThanOrEqual(0);
  });

  it('goes into the planner as at most ten points from start to end', () => {
    for (const r of routes) {
      const w = routeWaypoints(r.line);
      expect(w).toHaveLength(10);
      expect([w[0]!.lon, w[0]!.lat]).toEqual(r.line[0]);
      expect([w[9]!.lon, w[9]!.lat]).toEqual(r.line.at(-1));
    }
    expect(
      routeWaypoints([
        [50, 36],
        [50.1, 36],
      ]),
    ).toHaveLength(2);
  });
});

describe('seed place ids', () => {
  it('are the same everywhere, unique, and valid UUIDs', () => {
    expect(placeIdFor('node/1')).toBe(placeIdFor('node/1'));
    const ids = OSM_PLACE_SEED.map((p) => placeIdFor(p.osmId));
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids)
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
