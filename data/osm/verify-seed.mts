/**
 * Check every row of the OSM place seed (apps/api/src/seed/places.ts) against the live OSM API:
 * the element exists and is visible, its name and category (ride.lua rules) match, and a node is
 * within 25 m of the seed point. Read-only; a few batched requests (OSM API usage policy).
 *   pnpm --filter @ride/api seed:verify            → report, exit 1 on any mismatch
 *   pnpm --filter @ride/api seed:verify --json out.json
 */
import { writeFileSync } from 'node:fs';
import { OSM_PLACE_SEED } from '../../apps/api/src/seed/places.ts';
import { checkSeedRow, type OsmElement } from '../../apps/api/src/seed/verifyOsm.ts';

const API = 'https://api.openstreetmap.org/api/0.6';
const UA = 'rekab-seed-verify/1.0 (OSM ODbL attribution kept; read-only)';
const PLURAL = { node: 'nodes', way: 'ways', relation: 'relations' } as const;

async function get(url: string): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' } });
    if (res.status !== 429 && res.status < 500) return res;
    if (attempt === 4) return res;
    await new Promise((r) => setTimeout(r, attempt * 2000));
  }
}

/** Multi-fetch per type; the API 404s the whole batch if one id is missing, so fall back to singles. */
async function fetchAll(
  type: keyof typeof PLURAL,
  ids: string[],
): Promise<Map<string, OsmElement>> {
  const out = new Map<string, OsmElement>();
  for (let i = 0; i < ids.length; i += 100) {
    const batch = ids.slice(i, i + 100);
    const res = await get(`${API}/${PLURAL[type]}.json?${PLURAL[type]}=${batch.join(',')}`);
    if (res.ok) {
      for (const e of ((await res.json()) as { elements: OsmElement[] }).elements)
        out.set(`${e.type}/${e.id}`, e);
      continue;
    }
    for (const id of batch) {
      const one = await get(`${API}/${type}/${id}.json`);
      if (one.status === 410) out.set(`${type}/${id}`, { type, id: Number(id), visible: false });
      else if (one.ok)
        for (const e of ((await one.json()) as { elements: OsmElement[] }).elements)
          out.set(`${e.type}/${e.id}`, e);
    }
  }
  return out;
}

const byType = { node: [] as string[], way: [] as string[], relation: [] as string[] };
for (const p of OSM_PLACE_SEED) {
  const [type, id] = p.osmId.split('/') as [keyof typeof byType, string];
  byType[type].push(id);
}
const found = new Map<string, OsmElement>();
for (const type of Object.keys(byType) as (keyof typeof byType)[])
  if (byType[type].length) for (const [k, v] of await fetchAll(type, byType[type])) found.set(k, v);

const results = OSM_PLACE_SEED.map((p) => ({
  seed: p,
  check: checkSeedRow(p, found.get(p.osmId)),
}));
const bad = results.filter((r) => !r.check.ok);
for (const { seed, check } of bad)
  console.warn(`${seed.osmId}  ${seed.name}  ${JSON.stringify(check)}`);
console.warn(
  `checked ${results.length} rows against ${API} at ${new Date().toISOString()}: ${results.length - bad.length} ok, ${bad.length} mismatched`,
);
const jsonAt = process.argv.indexOf('--json');
if (jsonAt > 0 && process.argv[jsonAt + 1])
  writeFileSync(
    process.argv[jsonAt + 1]!,
    JSON.stringify({ checkedAt: new Date().toISOString(), results }, null, 1),
  );
process.exit(bad.length ? 1 : 0);
