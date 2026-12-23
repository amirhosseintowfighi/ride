import { normalizeFa } from '@ride/shared';
import type { OsmPlaceSeed } from './places';

/** An element as the OSM API returns it (`/api/0.6/nodes.json`, `ways.json`, `relations.json`). */
export interface OsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  visible?: boolean;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
}

/** Same rules, same order, as `category()` in data/osm/ride.lua. Keep them in step. */
export function osmCategory(t: Record<string, string>): string | null {
  if (t.amenity === 'fuel') return 'fuel';
  if (t.amenity === 'hospital' || t.healthcare === 'hospital') return 'hospital';
  if (['motorcycle_repair', 'motorcycle', 'car_repair', 'tyres'].includes(t.shop ?? ''))
    return 'repair';
  if (t.highway === 'rest_area' || t.highway === 'services') return 'rest';
  if (t.tourism === 'camp_site') return 'camp';
  if (['hotel', 'motel', 'guest_house', 'hostel'].includes(t.tourism ?? '')) return 'hotel';
  if (t.amenity === 'restaurant' || t.amenity === 'fast_food') return 'restaurant';
  if (
    ['attraction', 'viewpoint'].includes(t.tourism ?? '') ||
    t.natural === 'waterfall' ||
    ['castle', 'monument', 'archaeological_site', 'ruins'].includes(t.historic ?? '')
  )
    return 'attraction';
  return null;
}

/** metres, equirectangular — fine for "is this the same point" */
function metres(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const k = Math.PI / 180;
  const x = (b.lon - a.lon) * k * Math.cos(((a.lat + b.lat) / 2) * k);
  const y = (b.lat - a.lat) * k;
  return Math.hypot(x, y) * 6_371_000;
}

export type SeedCheck =
  | { osmId: string; ok: true }
  | {
      osmId: string;
      ok: false;
      problems: (
        | { kind: 'missing' }
        | { kind: 'deleted' }
        | { kind: 'name'; seed: string; osm: string | null }
        | { kind: 'category'; seed: string; osm: string | null }
        | { kind: 'moved'; metres: number }
      )[];
      /** what the row should be per OSM today, when it still qualifies (named + mapped category) */
      corrected?: Pick<OsmPlaceSeed, 'name' | 'nameEn' | 'categoryKey'>;
    };

/** Nodes must be within this of the seed point (ways/relations have no single point to compare). */
export const MAX_NODE_DRIFT_M = 25;

export function checkSeedRow(seed: OsmPlaceSeed, el: OsmElement | undefined): SeedCheck {
  if (!el) return { osmId: seed.osmId, ok: false, problems: [{ kind: 'missing' }] };
  if (el.visible === false)
    return { osmId: seed.osmId, ok: false, problems: [{ kind: 'deleted' }] };
  const t = el.tags ?? {};
  const name = t['name:fa'] ?? t.name ?? null; // same preference as ride.lua
  const cat = osmCategory(t);
  const problems: Extract<SeedCheck, { ok: false }>['problems'] = [];
  if (!name || normalizeFa(name) !== normalizeFa(seed.name))
    problems.push({ kind: 'name', seed: seed.name, osm: name });
  if (cat !== seed.categoryKey)
    problems.push({ kind: 'category', seed: seed.categoryKey, osm: cat });
  if (el.type === 'node' && el.lat !== undefined && el.lon !== undefined) {
    const d = metres(seed, { lat: el.lat, lon: el.lon });
    if (d > MAX_NODE_DRIFT_M) problems.push({ kind: 'moved', metres: Math.round(d) });
  }
  if (!problems.length) return { osmId: seed.osmId, ok: true };
  const qualifies = name && cat && cat !== 'rest' && cat !== 'restaurant';
  return {
    osmId: seed.osmId,
    ok: false,
    problems,
    ...(qualifies
      ? {
          corrected: {
            name,
            nameEn: t['name:en'] ?? null,
            categoryKey: cat as OsmPlaceSeed['categoryKey'],
          },
        }
      : {}),
  };
}
