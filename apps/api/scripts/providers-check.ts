/**
 * Live check of Neshan search, reverse geocoding and routing, about ten calls:
 *   NESHAN_API_KEY=... pnpm --filter @ride/api providers:check [--save] [--print-responses]
 * --save writes the real answers to src/providers/fixtures/neshan/ and the report next to them.
 * --print-responses ends the output with the same files, packed, for a CI log.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { checkNeshan, reportText } from '../src/providers/neshanCheck';

const print = (s: string) => process.stdout.write(`${s}\n`);
const key = process.env.NESHAN_API_KEY;
if (!key) {
  console.error('NESHAN_API_KEY is empty: nothing was called.');
  process.exit(2);
}
const report = await checkNeshan(key);
const text = reportText(report);
print(text);

const { calls, ...summary } = report;
const files: Record<string, unknown> = { 'report.json': summary };
calls.forEach((c, i) => {
  files[`${String(i + 1).padStart(2, '0')}-${c.service}.json`] = c;
});
if (process.argv.includes('--save') && report.reachable && !report.keyRefused) {
  const dir = new URL('../src/providers/fixtures/neshan/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  for (const [name, value] of Object.entries(files))
    writeFileSync(new URL(name, dir), `${JSON.stringify(value)}\n`);
  print(`\nSaved ${Object.keys(files).length} files in ${dir.pathname}`);
}
if (process.argv.includes('--print-responses')) {
  const packed = gzipSync(JSON.stringify(files)).toString('base64');
  print(`\nRESPONSES-BEGIN\n${packed.replace(/.{200}/g, '$&\n')}\nRESPONSES-END`);
}
if (!report.reachable || report.failures.length) process.exit(1);
