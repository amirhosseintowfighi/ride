import type { OfflinePack } from '@ride/shared';
import { createHash } from 'node:crypto';
import type { PackDisk } from '../src/packs/disk';

export const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

/** The PackDisk contract in memory. `files` survives a new store, like a disk survives an app kill. */
export function memoryDisk(
  o: { files?: Map<string, Uint8Array>; free?: number; path?: string } = {},
): PackDisk & { files: Map<string, Uint8Array> } {
  const files = o.files ?? new Map<string, Uint8Array>();
  const dir = (p: OfflinePack) => `${p.regionKey}/${p.version}/`;
  const markers = () => [...files].filter(([k]) => k.endsWith('pack.json'));
  return {
    files,
    installed: () =>
      markers().map(([k, v]) => ({
        pack: JSON.parse(Buffer.from(v).toString()) as OfflinePack,
        path: o.path ?? `/packs/${k.replace('/pack.json', '')}`,
      })),
    partial(pack, name) {
      const key = dir(pack) + name;
      const get = () => files.get(key) ?? new Uint8Array();
      return {
        size: () => get().length,
        append: (b) => void files.set(key, Buffer.concat([get(), b])),
        sha256: async () => sha(get()),
        remove: () => void files.delete(key),
      };
    },
    commit: (p) => void files.set(`${dir(p)}pack.json`, Buffer.from(JSON.stringify(p))),
    remove(region, keep = []) {
      for (const k of [...files.keys()])
        if (k.startsWith(`${region}/`) && !keep.some((v) => k.startsWith(`${region}/${v}/`)))
          files.delete(k);
    },
    partialBytes: (p) => p.files.reduce((n, f) => n + (files.get(dir(p) + f.name)?.length ?? 0), 0),
    freeBytes: () => o.free ?? 10_000_000_000,
  };
}

/** A pack with made-up bytes; only sizes and checksums matter here. */
export function fakePack(version = 'v1', size = 2500) {
  const content = {
    'tiles.pmtiles': new Uint8Array(size).map((_, i) => (i * 7 + version.length) % 251),
    'index.sqlite': new Uint8Array(300).map((_, i) => (i + version.charCodeAt(1)) % 256),
  };
  const files = (['tiles.pmtiles', 'index.sqlite'] as const).map((name) => ({
    name,
    bytes: content[name].length,
    sha256: sha(content[name]),
    url: `/packs/test-area/${version}/${name}`,
  }));
  const pack: OfflinePack = {
    regionKey: 'test-area',
    nameFa: 'محدوده‌ی آزمون',
    coverage: { kind: 'area', noteFa: 'مستطیلی است، نه مرز استان.', sourceFa: 'فهرست اولیه' },
    bbox: [49, 36, 51, 38],
    version,
    bytes: files.reduce((n, f) => n + f.bytes, 0),
    sha256: 'a'.repeat(64),
    minZoom: 0,
    maxZoom: 10,
    basemapBuild: null,
    osmDataAt: '2026-12-20T04:00:00.000Z',
    builtAt: '2026-12-21T00:00:00.000Z',
    attribution: '© OpenStreetMap contributors, ODbL 1.0',
    files,
  };
  return { pack, content };
}

/** Serves Range requests like GET /packs/… does; `before` can break or delay a request. */
export function rangeServer(
  packs: ReturnType<typeof fakePack>[],
  before: (n: number, range: string) => Response | Promise<Response | void> | void = () => {},
) {
  const ranges: string[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const range = (init.headers as Record<string, string>).range!;
    ranges.push(`${url.split('/').pop()} ${range}`);
    const early = await before(ranges.length, range);
    if (init.signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
    if (early) return early;
    for (const { pack, content } of packs) {
      const f = pack.files.find((x) => url === `http://api${x.url}`);
      const m = /^bytes=(\d+)-(\d+)$/.exec(range);
      if (f && m)
        return new Response(Buffer.from(content[f.name].subarray(+m[1]!, +m[2]! + 1)), {
          status: 206,
        });
    }
    return new Response('{}', { status: 410 });
  }) as unknown as typeof fetch;
  return { fetchImpl, ranges };
}
