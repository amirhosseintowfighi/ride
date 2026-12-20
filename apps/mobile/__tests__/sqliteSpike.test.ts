import { runFtsSpike, type SqlRunner } from '../src/spike/sqliteSpike';

/** Minimal fake that emulates the FTS prefix MATCH we use, to test the spike's logic off-device. */
function fakeDb(): SqlRunner & { rows: { name: string; norm: string }[] } {
  const rows: { name: string; norm: string }[] = [];
  return {
    rows,
    async execute(sql, params = []) {
      if (sql.startsWith('INSERT')) rows.push({ name: String(params[0]), norm: String(params[1]) });
      if (sql.startsWith('SELECT')) {
        const prefix = String(params[0]).replace(/^"|"\*$/g, '');
        return { rows: rows.filter((r) => r.norm.split(' ').some((w) => w.startsWith(prefix))) };
      }
      return { rows: [] };
    },
  };
}

describe('FTS spike logic', () => {
  it('matches Arabic-letter input against Persian names via normalizeFa', async () => {
    expect(await runFtsSpike(fakeDb(), 'كندوان')).toEqual(['كندوان']);
    expect(await runFtsSpike(fakeDb(), 'ابعلي')).toEqual(['آبعلی']);
  });
});
