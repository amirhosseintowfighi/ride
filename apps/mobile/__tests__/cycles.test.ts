import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const ROOT = resolve(__dirname, '../../..');
const DIRS = [
  'apps/mobile/src',
  ...readdirSync(join(ROOT, 'packages')).map((p) => `packages/${p}/src`),
];
const file = (base: string) =>
  ['.ts', '.tsx', '/index.ts', '/index.tsx'].map((end) => base + end).find(existsSync);

/** what a file loads when it runs; `import type` is gone by then */
function loads(from: string): string[] {
  const text = readFileSync(from, 'utf8');
  return [...text.matchAll(/^(?:import|export)\s(?!type\b)(?:[^;'"]*?from\s)?\s*'([^']+)'/gm)]
    .map(([, to]) => {
      if (to!.startsWith('.')) return file(resolve(dirname(from), to!));
      const [, name, part = 'index'] = /^@ride\/([^/]+)(?:\/(.+))?$/.exec(to!) ?? [];
      return name && file(join(ROOT, 'packages', name, 'src', part));
    })
    .filter((f): f is string => !!f);
}

// In development React Native lays a notice about it over the screen, and a value can be missing
// while the app starts (docs/FLAKES.md).
it('no files of the app and its packages load each other in a circle', () => {
  const state = new Map<string, 'open' | 'done'>();
  const circles: string[] = [];
  const visit = (f: string, path: string[]) => {
    if (state.get(f) === 'open')
      circles.push([...path.slice(path.indexOf(f)), f].map((p) => relative(ROOT, p)).join(' > '));
    if (state.has(f)) return;
    state.set(f, 'open');
    for (const next of loads(f)) visit(next, [...path, f]);
    state.set(f, 'done');
  };
  for (const dir of DIRS)
    for (const f of readdirSync(join(ROOT, dir), { recursive: true, encoding: 'utf8' }))
      if (/\.tsx?$/.test(f) && !/\.(test|d)\.tsx?$/.test(f)) visit(join(ROOT, dir, f), []);
  expect(state.size).toBeGreaterThan(150);
  expect(circles).toEqual([]);
});
