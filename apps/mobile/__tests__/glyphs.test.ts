/** One label in a script we don't ship makes MapLibre fail the font request for its whole tile. */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

it.each(['Vazirmatn-Regular', 'Vazirmatn-Bold'])('%s has every block of 256 letters', (font) => {
  const have = new Set(readdirSync(join(__dirname, '../assets/map/glyphs', font)));
  const missing = Array.from({ length: 256 }, (_, i) => `${i * 256}-${i * 256 + 255}.pbf`).filter(
    (f) => !have.has(f),
  );
  expect(missing).toEqual([]);
});
