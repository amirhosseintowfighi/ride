import { ftsPrefixQuery, READABLE_PACK_INDEX_VERSIONS } from './packs';
import type { PlaceCategory } from './places';
import { normalizeFa } from './text';

/** Queries over a pack's `index.sqlite`. The app runs them on op-sqlite, the API tests on node:sqlite. */
export type RunSql = (
  sql: string,
  params: (string | number)[],
) => Promise<Record<string, unknown>[]>;

export interface PackPlace {
  id: string;
  category: string;
  name: string;
  lat: number;
  lon: number;
  phone: string | null;
  openingHours: string | null;
  verified: boolean;
  /** empty = unknown, never "none" (D-012) */
  fuelTypes: string[];
}

export type PackHit =
  | { kind: 'place'; id: string; name: string; lat: number; lon: number; place: PackPlace }
  | {
      kind: 'settlement';
      id: string;
      name: string;
      lat: number;
      lon: number;
      settlement: 'city' | 'town' | 'village' | 'hamlet';
    };

/** False when this app build can't read the pack (older or newer layout): download it again. */
export async function packIndexReadable(run: RunSql): Promise<boolean> {
  const [row] = await run("SELECT value FROM meta WHERE key = 'schema_version'", []);
  return READABLE_PACK_INDEX_VERSIONS.includes(Number(row?.value));
}

export async function packCategories(run: RunSql): Promise<PlaceCategory[]> {
  // only categories that have something in this pack: an empty filter would look like broken data
  const rows = await run(
    `SELECT key, name_fa, icon, ord FROM categories
     WHERE key IN (SELECT category FROM places) ORDER BY ord, key`,
    [],
  );
  return rows.map((r) => ({
    key: String(r.key),
    nameFa: String(r.name_fa),
    icon: String(r.icon),
    order: Number(r.ord),
  }));
}

const PLACE_COLUMNS = 'id, category, name, lat, lon, phone, opening_hours, verified, fuel_types';

function toPlace(r: Record<string, unknown>): PackPlace {
  return {
    id: String(r.id),
    category: String(r.category),
    name: String(r.name),
    lat: Number(r.lat),
    lon: Number(r.lon),
    phone: r.phone === null ? null : String(r.phone),
    openingHours: r.opening_hours === null ? null : String(r.opening_hours),
    verified: Number(r.verified) === 1,
    fuelTypes: JSON.parse(String(r.fuel_types)) as string[],
  };
}

export async function packPlaces(run: RunSql): Promise<PackPlace[]> {
  return (await run(`SELECT ${PLACE_COLUMNS} FROM places ORDER BY id`, [])).map(toPlace);
}

const SIZE: Record<string, number> = { city: 0, town: 1, village: 3, hamlet: 4 };

/**
 * Names starting with what was typed, best first: exact name, then names that begin with the query,
 * then the rest; inside each group cities and towns, places, villages, hamlets.
 */
export async function searchPack(run: RunSql, query: string, limit = 20): Promise<PackHit[]> {
  const match = ftsPrefixQuery(query);
  if (!match) return [];
  const settlements = await run(
    `SELECT s.osm_id AS id, s.kind, s.name, s.name_fa, s.population, s.lat, s.lon
     FROM search JOIN settlements s ON s.osm_id = search.ref
     WHERE search MATCH ? AND search.kind = 'settlement' ORDER BY rank LIMIT 300`,
    [match],
  );
  const places = await run(
    `SELECT ${PLACE_COLUMNS.split(', ')
      .map((c) => `p.${c}`)
      .join(', ')}
     FROM search JOIN places p ON p.id = search.ref
     WHERE search MATCH ? AND search.kind = 'place' ORDER BY rank LIMIT 300`,
    [match],
  );
  return rankHits(query, settlements, places, limit);
}

/** The rows of either database (names as in `index.sqlite`), in the order `searchPack` promises. */
export function rankHits(
  query: string,
  settlements: Record<string, unknown>[],
  places: Record<string, unknown>[],
  limit: number,
): PackHit[] {
  const q = normalizeFa(query);
  const closeness = (name: string) => {
    const n = normalizeFa(name);
    return n === q ? 0 : n.startsWith(q) ? 1 : 2;
  };
  const hits: { hit: PackHit; order: [number, number, number] }[] = [
    ...settlements.map((r) => {
      const kind = String(r.kind) as 'city' | 'town' | 'village' | 'hamlet';
      const name = String(r.name_fa ?? r.name);
      return {
        hit: {
          kind: 'settlement' as const,
          id: String(r.id),
          name,
          lat: Number(r.lat),
          lon: Number(r.lon),
          settlement: kind,
        },
        order: [closeness(name), SIZE[kind] ?? 5, -Number(r.population ?? 0)] as [
          number,
          number,
          number,
        ],
      };
    }),
    ...places.map((r) => {
      const place = toPlace(r);
      const { id, name, lat, lon } = place;
      return {
        hit: { kind: 'place' as const, id, name, lat, lon, place },
        order: [closeness(name), 2, place.verified ? -1 : 0] as [number, number, number],
      };
    }),
  ];
  return hits
    .sort((a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1] || a.order[2] - b.order[2])
    .slice(0, limit)
    .map((h) => h.hit);
}
