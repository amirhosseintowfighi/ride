import { rm } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { ftsPrefixQuery, normalizeFa, PACK_INDEX_SCHEMA_VERSION } from '@ride/shared';

export interface IndexPlace {
  id: string;
  categoryKey: string;
  name: string;
  nameEn: string | null;
  lat: number;
  lon: number;
  phone: string | null;
  openingHours: string | null;
  premium: boolean;
  verified: boolean;
  fuelTypes: string[];
}

export interface IndexSettlement {
  osmId: string;
  kind: string;
  name: string;
  nameFa: string | null;
  nameEn: string | null;
  population: number | null;
  lat: number;
  lon: number;
}

/**
 * The on-device search/POI file shipped in every pack (`index.sqlite`). Layout v1:
 *   meta(key, value)                      schema_version, region, built_at, osm_data_at, attribution
 *   places(id, category, name, …)         public fields only (no tested note, no photos)
 *   settlements(osm_id, kind, name, …)
 *   search  FTS5(text, kind, ref)         text = normalizeFa(all names); kind = place|settlement
 * The app must query with `ftsPrefixQuery` from @ride/shared so both sides normalise alike.
 */
export async function writeIndexDb(
  path: string,
  data: {
    regionKey: string;
    builtAt: Date;
    osmDataAt: Date | null;
    attribution: string;
    places: IndexPlace[];
    settlements: IndexSettlement[];
  },
): Promise<void> {
  await rm(path, { force: true });
  const db = new DatabaseSync(path);
  try {
    db.exec(`
      PRAGMA journal_mode = DELETE;
      CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
      CREATE TABLE places (
        id TEXT PRIMARY KEY, category TEXT NOT NULL, name TEXT NOT NULL, name_en TEXT,
        lat REAL NOT NULL, lon REAL NOT NULL, phone TEXT, opening_hours TEXT,
        premium INTEGER NOT NULL, verified INTEGER NOT NULL, fuel_types TEXT NOT NULL
      );
      CREATE INDEX places_category ON places (category);
      CREATE TABLE settlements (
        osm_id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, name_fa TEXT,
        name_en TEXT, population INTEGER, lat REAL NOT NULL, lon REAL NOT NULL
      );
      CREATE VIRTUAL TABLE search USING fts5(
        text, kind UNINDEXED, ref UNINDEXED, tokenize = 'unicode61 remove_diacritics 2'
      );
    `);
    const meta = db.prepare('INSERT INTO meta VALUES (?, ?)');
    meta.run('schema_version', String(PACK_INDEX_SCHEMA_VERSION));
    meta.run('region', data.regionKey);
    meta.run('built_at', data.builtAt.toISOString());
    meta.run('osm_data_at', data.osmDataAt?.toISOString() ?? null);
    meta.run('attribution', data.attribution);

    const place = db.prepare('INSERT INTO places VALUES (?,?,?,?,?,?,?,?,?,?,?)');
    const settlement = db.prepare('INSERT INTO settlements VALUES (?,?,?,?,?,?,?,?)');
    const search = db.prepare('INSERT INTO search (text, kind, ref) VALUES (?, ?, ?)');
    const text = (...names: (string | null)[]) =>
      normalizeFa([...new Set(names.filter((n): n is string => !!n))].join(' '));

    db.exec('BEGIN');
    for (const p of data.places) {
      place.run(
        p.id,
        p.categoryKey,
        p.name,
        p.nameEn,
        p.lat,
        p.lon,
        p.phone,
        p.openingHours,
        p.premium ? 1 : 0,
        p.verified ? 1 : 0,
        JSON.stringify(p.fuelTypes),
      );
      search.run(text(p.name, p.nameEn), 'place', p.id);
    }
    for (const s of data.settlements) {
      settlement.run(s.osmId, s.kind, s.name, s.nameFa, s.nameEn, s.population, s.lat, s.lon);
      search.run(text(s.name, s.nameFa, s.nameEn), 'settlement', s.osmId);
    }
    db.exec('COMMIT');
    db.exec("INSERT INTO search (search) VALUES ('optimize'); VACUUM;");
  } finally {
    db.close();
  }
}

/** Reference implementation of the device-side lookup (the app runs the same SQL, M2b). */
export function searchIndexDb(
  path: string,
  query: string,
  limit = 20,
): { kind: 'place' | 'settlement'; ref: string }[] {
  const match = ftsPrefixQuery(query);
  if (!match) return [];
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    return db
      .prepare('SELECT kind, ref FROM search WHERE search MATCH ? ORDER BY rank LIMIT ?')
      .all(match, limit) as { kind: 'place' | 'settlement'; ref: string }[];
  } finally {
    db.close();
  }
}
