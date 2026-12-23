import type { RunSql } from '@ride/shared';
import { open } from '@op-engineering/op-sqlite';

/** Opens a downloaded pack's index read-only, so the verified file is never modified. */
export function openPackIndex(packPath: string): { run: RunSql; close: () => void } {
  const db = open({ name: 'index.sqlite', location: packPath, readOnly: true });
  return {
    run: async (sql, params) => (await db.execute(sql, params)).rows,
    close: () => db.close(),
  };
}
export type OpenIndex = typeof openPackIndex;
