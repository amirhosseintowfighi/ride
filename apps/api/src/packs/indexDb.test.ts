import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { PACK_INDEX_SCHEMA_VERSION } from '@ride/shared';
import { describe, expect, it } from 'vitest';
import { searchIndexDb, writeIndexDb } from './indexDb';
import { fileDigest, packDigest } from './manifest';

// test rows only — names of real places, coordinates approximate, nothing here is shipped
const path = join(mkdtempSync(join(tmpdir(), 'idx-')), 'index.sqlite');
await writeIndexDb(path, {
  regionKey: 'ir-01',
  builtAt: new Date('2026-12-21T00:00:00Z'),
  osmDataAt: null,
  attribution: '© OpenStreetMap contributors (ODbL)',
  places: [
    {
      id: 'p1',
      categoryKey: 'fuel',
      name: 'پمپ بنزين كرج', // Arabic ي and ك, as often found in OSM
      nameEn: null,
      lat: 35.8,
      lon: 51.0,
      phone: null,
      openingHours: null,
      premium: false,
      verified: false,
      fuelTypes: ['regular'],
    },
  ],
  settlements: [
    {
      osmId: 'node/1',
      kind: 'village',
      name: 'ماسوله',
      nameFa: 'ماسوله',
      nameEn: 'Masuleh',
      population: null,
      lat: 37.15,
      lon: 48.99,
    },
  ],
});

describe('pack index.sqlite', () => {
  it('finds settlements and places by prefix, whichever ی/ک spelling is typed', () => {
    expect(searchIndexDb(path, 'ماسو')).toEqual([{ kind: 'settlement', ref: 'node/1' }]);
    expect(searchIndexDb(path, 'masu')).toEqual([{ kind: 'settlement', ref: 'node/1' }]);
    expect(searchIndexDb(path, 'بنزین کرج')).toEqual([{ kind: 'place', ref: 'p1' }]);
    expect(searchIndexDb(path, 'بنزين كر')).toEqual([{ kind: 'place', ref: 'p1' }]);
    expect(searchIndexDb(path, 'تبریز')).toEqual([]);
    expect(searchIndexDb(path, '  ')).toEqual([]);
  });

  it('records its layout version and carries only public place fields', () => {
    const db = new DatabaseSync(path, { readOnly: true });
    const meta = Object.fromEntries(
      (db.prepare('SELECT key, value FROM meta').all() as { key: string; value: string }[]).map(
        (r) => [r.key, r.value],
      ),
    );
    expect(meta.schema_version).toBe(String(PACK_INDEX_SCHEMA_VERSION));
    const cols = (db.prepare('PRAGMA table_info(places)').all() as { name: string }[]).map(
      (c) => c.name,
    );
    expect(cols).not.toContain('tested_note');
    expect(db.prepare('SELECT fuel_types FROM places').get()).toEqual({
      fuel_types: '["regular"]',
    });
    db.close();
  });

  it('digests are exact and order-independent', async () => {
    const d = await fileDigest(path);
    expect(d.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(d.bytes).toBeGreaterThan(0);
    const a = { name: 'a', sha256: '1'.repeat(64) };
    const b = { name: 'b', sha256: '2'.repeat(64) };
    expect(packDigest([a, b])).toBe(packDigest([b, a]));
    expect(packDigest([a, b])).not.toBe(packDigest([a]));
  });
});
