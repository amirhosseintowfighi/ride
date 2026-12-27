import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  PACK_INDEX_SCHEMA_VERSION,
  packCategories,
  packIndexReadable,
  packPlaces,
  searchPack,
} from '@ride/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { openIndexDb, writeIndexDb } from './indexDb';
import { fileDigest, packDigest } from './manifest';

// test rows only — names of real places, coordinates approximate, nothing here is shipped
const path = join(mkdtempSync(join(tmpdir(), 'idx-')), 'index.sqlite');
await writeIndexDb(path, {
  regionKey: 'ir-01',
  builtAt: new Date('2026-12-21T00:00:00Z'),
  osmDataAt: null,
  attribution: '© OpenStreetMap contributors (ODbL)',
  categories: [
    { key: 'hospital', nameFa: 'بیمارستان', icon: 'hospital', order: 2 },
    { key: 'fuel', nameFa: 'پمپ‌بنزین', icon: 'fuel', order: 1 },
  ],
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
    ...(
      [
        ['node/2', 'village', 'رشت‌آباد', null],
        ['node/3', 'city', 'رشت', 679995],
        ['node/4', 'village', 'رشت', null],
        ['node/5', 'hamlet', 'کوی رشت', null],
      ] as const
    ).map(([osmId, kind, name, population]) => ({
      osmId,
      kind,
      name,
      nameFa: null,
      nameEn: null,
      population,
      lat: 37,
      lon: 49,
    })),
  ],
});

describe('pack index.sqlite', () => {
  const { run, close } = openIndexDb(path);
  afterAll(close);
  const search = async (q: string) => (await searchPack(run, q)).map((h) => h.id);

  it('finds settlements and places by prefix, whichever ی/ک spelling is typed', async () => {
    expect(await search('ماسو')).toEqual(['node/1']);
    expect(await search('masu')).toEqual(['node/1']);
    expect(await search('بنزین کرج')).toEqual(['p1']);
    expect(await search('بنزين كر')).toEqual(['p1']);
    expect(await search('تبریز')).toEqual([]);
    expect(await search('  ')).toEqual([]);
  });

  it('puts the exact name first, and the city before a village of the same name', async () => {
    expect(await search('رشت')).toEqual(['node/3', 'node/4', 'node/2', 'node/5']);
  });

  it('serves the offline filters and places the app shows', async () => {
    expect(await packIndexReadable(run)).toBe(true);
    // the empty hospital category is not offered as a filter
    expect((await packCategories(run)).map((c) => c.nameFa)).toEqual(['پمپ‌بنزین']);
    expect(await packPlaces(run)).toEqual([
      {
        id: 'p1',
        category: 'fuel',
        name: 'پمپ بنزين كرج',
        lat: 35.8,
        lon: 51.0,
        phone: null,
        openingHours: null,
        verified: false,
        fuelTypes: ['regular'],
      },
    ]);
  });

  it('a map from before the last layout still opens, one from a newer app does not', async () => {
    const readable = (v: string) => packIndexReadable(async () => [{ value: v }]);
    expect(await Promise.all(['1', '2', '3', '4'].map(readable))).toEqual([
      false,
      true,
      true,
      false,
    ]);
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
    expect(cols).not.toContain('premium');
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
