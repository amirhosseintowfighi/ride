/**
 * M0 spike (b): op-sqlite with FTS5 inside the Expo dev client, using our Persian normaliser.
 * Pure logic is separated from the DB handle so it can be unit-tested with a fake.
 */
import { normalizeFa } from '@ride/shared';

export interface SqlRunner {
  execute(sql: string, params?: (string | number)[]): Promise<{ rows: Record<string, unknown>[] }>;
}

const SAMPLE = ['ماسوله', 'رامسر', 'چالوس', 'كندوان', 'آبعلی'];

export async function runFtsSpike(db: SqlRunner, query: string): Promise<string[]> {
  await db.execute('DROP TABLE IF EXISTS spike_places');
  await db.execute('CREATE VIRTUAL TABLE spike_places USING fts5(name, norm)');
  for (const name of SAMPLE) {
    await db.execute('INSERT INTO spike_places (name, norm) VALUES (?, ?)', [
      name,
      normalizeFa(name),
    ]);
  }
  // prefix query on the normalised column; quote to keep FTS syntax safe
  const q = `"${normalizeFa(query).replace(/"/g, '')}"*`;
  const res = await db.execute('SELECT name FROM spike_places WHERE norm MATCH ? ORDER BY rank', [
    q,
  ]);
  return res.rows.map((r) => String(r.name));
}
