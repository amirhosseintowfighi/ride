import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { expect } from 'vitest';

export const updating = () =>
  (expect.getState() as unknown as { snapshotState: { _updateSnapshot: string } }).snapshotState
    ._updateSnapshot === 'all';
const raw = (png: Buffer) => sharp(png).ensureAlpha().raw().toBuffer();

/** A generated PNG in the repository: written by `vitest run -u`, compared otherwise. */
export async function expectPicture(file: string, png: Buffer) {
  if (updating()) writeFileSync(file, png);
  expect(existsSync(file)).toBe(true);
  const [now, then] = [await raw(png), await raw(readFileSync(file))];
  expect(then.length).toBe(now.length);
  // another system may round an edge differently
  let off = 0;
  for (let i = 0; i < now.length; i++) off += Math.abs(now[i]! - then[i]!);
  expect(off / now.length).toBeLessThan(1);
}
