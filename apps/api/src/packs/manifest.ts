import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';

export async function fileDigest(path: string): Promise<{ bytes: number; sha256: string }> {
  const h = createHash('sha256');
  for await (const chunk of createReadStream(path)) h.update(chunk as Buffer);
  return { bytes: (await stat(path)).size, sha256: h.digest('hex') };
}

/** One id for a whole pack version: sha256 of the sorted `sha256sum`-style lines of its files. */
export function packDigest(files: { name: string; sha256: string }[]): string {
  const lines = files
    .map((f) => `${f.sha256}  ${f.name}\n`)
    .sort()
    .join('');
  return createHash('sha256').update(lines).digest('hex');
}
