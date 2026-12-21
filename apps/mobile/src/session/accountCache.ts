import { open } from '@op-engineering/op-sqlite';
import { meSchema, userMotorcycleSchema, type Me, type UserMotorcycle } from '@ride/shared';
import { z } from 'zod';

/** Last known profile and garage, so offline mode can show them (docs/OFFLINE-SESSION.md). */
export interface AccountCache {
  load(): Promise<{ me: Me | null; bikes: UserMotorcycle[] | null }>;
  save(key: 'me' | 'bikes', value: Me | UserMotorcycle[]): Promise<void>;
  clear(): Promise<void>;
}

export function createAccountCache(): AccountCache {
  const db = open({ name: 'app.db' });
  const ready = db.execute(
    'CREATE TABLE IF NOT EXISTS account_cache (key TEXT PRIMARY KEY, json TEXT NOT NULL)',
  );
  return {
    async load() {
      await ready;
      const { rows } = await db.execute('SELECT key, json FROM account_cache');
      const read = <T>(key: string, schema: z.ZodType<T>): T | null => {
        const row = rows.find((r) => r.key === key);
        if (!row) return null;
        try {
          return schema.parse(JSON.parse(String(row.json)));
        } catch {
          return null; // written by another app version: ignore, the next sync rewrites it
        }
      };
      return { me: read('me', meSchema), bikes: read('bikes', z.array(userMotorcycleSchema)) };
    },
    async save(key, value) {
      await ready;
      await db.execute('INSERT OR REPLACE INTO account_cache (key, json) VALUES (?, ?)', [
        key,
        JSON.stringify(value),
      ]);
    },
    async clear() {
      await ready;
      await db.execute('DELETE FROM account_cache');
    },
  };
}
