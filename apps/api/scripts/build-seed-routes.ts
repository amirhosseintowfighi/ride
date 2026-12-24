/**
 * Builds apps/api/src/seed/routes.json: real road lines and heights for the routes in seed-route-specs.ts.
 * Run (needs go-pmtiles and GDAL, about a minute):
 *   PMTILES_BIN=go-pmtiles pnpm --filter @ride/api seed:routes
 * Roads and towns: OpenStreetMap through a Protomaps daily build (ODbL). Heights: Terrain Tiles on
 * AWS Open Data (sources in THIRD_PARTY_NOTICES.md). Nothing is drawn or guessed: a route whose
 * towns or road can't be found fails the build.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  elevationGainM,
  fillGaps,
  haversineM,
  lerp,
  maxSustainedGradePct,
  resample,
  simplify,
  smooth,
} from '@ride/geo';
import type { LatLon } from '@ride/shared';
import sharp from 'sharp';
import { ROUTES, type RouteSpec } from './seed-route-specs';

const BUILD = process.env.PROTOMAPS_BUILD ?? '20261222';
const PMTILES = process.env.PMTILES_BIN ?? 'pmtiles';
const OUT = new URL('../src/seed/routes.json', import.meta.url).pathname;
/** kept between runs when set, so a changed route doesn't download everything again */
const CACHE = process.env.ROUTES_CACHE ?? mkdtempSync(join(tmpdir(), 'routes-'));
mkdirSync(CACHE, { recursive: true });

/** Line ends this close to another road are the same junction, cut by a tile border. */
const JOIN_M = 12;
const HEIGHT_ZOOM = 12;
/** The height grid is ~30 m wide, so bridges and cliffs beside the road look like steep road. */
const MAX_GRADE_PCT = 18;
/** motorways are closed to motorcycles (D-009), paths are not roads */
const COST: Record<string, number> = { major_road: 1, minor_road: 1.5 };

interface Feature {
  properties: Record<string, string | undefined>;
  geometry: { type: string; coordinates: unknown };
}

function layer(file: string, name: string): Feature[] {
  const out = execFileSync(
    'ogr2ogr',
    [
      '-f',
      'GeoJSONSeq',
      '/vsistdout/',
      file,
      name,
      '-t_srs',
      'EPSG:4326',
      '-lco',
      'COORDINATE_PRECISION=6',
    ],
    { maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'ignore'] },
  );
  return out
    .toString()
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l.slice(l.indexOf('{'))));
}

const plain = (s: string) =>
  s
    .replace(/[\s\u200c]/g, '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/آ/g, 'ا');

function town(features: Feature[], { name, near }: RouteSpec['points'][number]): LatLon {
  const at = { lat: near[0], lon: near[1] };
  const found = features
    .filter((f) =>
      [f.properties.name, f.properties['name:fa']].some((n) => n && plain(n) === plain(name)),
    )
    .map((f) => {
      const [lon, lat] = f.geometry.coordinates as [number, number];
      return { lat, lon };
    })
    .sort((a, b) => haversineM(a, at) - haversineM(b, at))[0];
  if (!found || haversineM(found, at) > 15_000) throw new Error(`town not found: ${name}`);
  return found;
}

interface Edge {
  to: number;
  m: number;
  cost: number;
  road: string;
  /** in a tunnel or on a bridge the ground's height is not the road's */
  offGround: boolean;
}
type Way = Pick<Edge, 'cost' | 'road' | 'offGround'> & { oneway: boolean };

class Roads {
  private nodes: LatLon[] = [];
  private edges: Edge[][] = [];
  private ids = new Map<string, number>();
  private segments: ({ a: number; b: number } & Way)[] = [];
  /** nodes of the largest connected network */
  private main = new Set<number>();
  private grid = new Map<string, number[]>();

  constructor(features: Feature[]) {
    const lines: { line: number[]; way: Way }[] = [];
    for (const { properties: p, geometry: g } of features) {
      const cost = COST[p.kind ?? ''];
      if (!cost || p.kind_detail === 'service') continue;
      const parts = (g.type === 'LineString' ? [g.coordinates] : g.coordinates) as [
        number,
        number,
      ][][];
      for (const part of parts)
        lines.push({
          line: part.map(([lon, lat]) => this.node({ lat, lon })),
          way: {
            cost,
            road: `${p.kind_detail} ${p.ref ?? ''}`.trim(),
            offGround: !!(p.is_tunnel || p.is_bridge),
            oneway: p.oneway === 'yes',
          },
        });
    }
    for (const { line, way } of lines)
      for (let i = 1; i < line.length; i++)
        if (line[i] !== line[i - 1]) this.segments.push({ a: line[i - 1]!, b: line[i]!, ...way });
    this.segments.forEach((s, i) => {
      for (const c of this.cells(this.nodes[s.a]!, this.nodes[s.b]!)) {
        const list = this.grid.get(c);
        if (list) list.push(i);
        else this.grid.set(c, [i]);
      }
    });
    // where a line ends on the middle of another road, that road gets a node there
    const cuts = new Map<number, { f: number; node: number }[]>();
    for (const end of new Set(lines.flatMap((l) => [l.line[0]!, l.line.at(-1)!])))
      for (const { segment, f, m } of this.nearSegments(this.nodes[end]!, JOIN_M)) {
        const { a, b } = this.segments[segment]!;
        if (a === end || b === end || m > JOIN_M) continue;
        cuts.set(segment, [...(cuts.get(segment) ?? []), { f, node: end }]);
      }
    this.segments.forEach((s, i) => {
      const chain = [s.a, ...(cuts.get(i) ?? []).sort((x, y) => x.f - y.f).map((c) => c.node), s.b];
      for (let k = 1; k < chain.length; k++) this.link(chain[k - 1]!, chain[k]!, s);
    });
    this.main = this.largestNetwork();
  }

  private node(p: LatLon): number {
    const key = `${p.lat.toFixed(6)},${p.lon.toFixed(6)}`;
    let id = this.ids.get(key);
    if (id === undefined) {
      id = this.nodes.push(p) - 1;
      this.edges.push([]);
      this.ids.set(key, id);
    }
    return id;
  }

  private link(a: number, b: number, { cost, road, offGround, oneway }: Way) {
    const m = haversineM(this.nodes[a]!, this.nodes[b]!);
    const edge = { m, cost: m * cost, road, offGround };
    this.edges[a]!.push({ ...edge, to: b });
    // against the traffic: only good for finding connected roads
    this.edges[b]!.push({ ...edge, to: a, cost: oneway ? Infinity : edge.cost });
  }

  private largestNetwork(): Set<number> {
    const seen = new Set<number>();
    let largest = new Set<number>();
    for (let start = 0; start < this.nodes.length; start++) {
      if (seen.has(start)) continue;
      const net = new Set([start]);
      for (const n of net) for (const e of this.edges[n]!) net.add(e.to);
      for (const n of net) seen.add(n);
      if (net.size > largest.size) largest = net;
    }
    return largest;
  }

  private *cells(a: LatLon, b: LatLon, pad = 0) {
    const c = (v: number) => Math.floor(v / 0.002);
    for (let y = c(Math.min(a.lat, b.lat)) - pad; y <= c(Math.max(a.lat, b.lat)) + pad; y++)
      for (let x = c(Math.min(a.lon, b.lon)) - pad; x <= c(Math.max(a.lon, b.lon)) + pad; x++)
        yield `${y},${x}`;
  }

  private nearSegments(p: LatLon, withinM: number) {
    const seen = new Set<number>();
    const out: { segment: number; f: number; m: number }[] = [];
    for (const c of this.cells(p, p, Math.ceil(withinM / 150)))
      for (const i of this.grid.get(c) ?? []) {
        if (seen.has(i)) continue;
        seen.add(i);
        const a = this.nodes[this.segments[i]!.a]!;
        const b = this.nodes[this.segments[i]!.b]!;
        const k = Math.cos((p.lat * Math.PI) / 180);
        const [bx, by] = [(b.lon - a.lon) * k, b.lat - a.lat];
        const [px, py] = [(p.lon - a.lon) * k, p.lat - a.lat];
        const f = Math.max(0, Math.min(1, (px * bx + py * by) / (bx * bx + by * by)));
        const m = haversineM(p, lerp(a, b, f));
        if (m <= withinM) out.push({ segment: i, f, m });
      }
    return out;
  }

  /** the road node closest to a town, within 1.5 km */
  private snap(p: LatLon): number {
    // a main road is where a route starts, not the lane next to the town's name
    const near = this.nearSegments(p, 1500)
      .filter((x) => this.main.has(this.segments[x.segment]!.a))
      .sort(
        (x, y) =>
          x.m * this.segments[x.segment]!.cost ** 3 - y.m * this.segments[y.segment]!.cost ** 3,
      )[0];
    if (!near) throw new Error('no road near a town');
    const s = this.segments[near.segment]!;
    return near.f < 0.5 ? s.a : s.b;
  }

  route(from: LatLon, to: LatLon) {
    const [start, end] = [this.snap(from), this.snap(to)];
    const dist = new Map<number, number>([[start, 0]]);
    const back = new Map<number, { from: number; edge: Edge }>();
    const done = new Set<number>();
    const heap: [number, number][] = [[0, start]];
    while (heap.length) {
      const [d, n] = pop(heap);
      if (done.has(n)) continue;
      done.add(n);
      if (n === end) break;
      for (const edge of this.edges[n]!) {
        const next = d + edge.cost;
        if (next >= (dist.get(edge.to) ?? Infinity)) continue;
        dist.set(edge.to, next);
        back.set(edge.to, { from: n, edge });
        push(heap, [next, edge.to]);
      }
    }
    if (!done.has(end)) throw new Error('no road between two towns');
    const line = [this.nodes[end]!];
    const offGround = [false];
    const roads: Record<string, number> = {};
    for (let n = end; n !== start;) {
      const { from: f, edge } = back.get(n)!;
      roads[edge.road] = (roads[edge.road] ?? 0) + edge.m;
      line.push(this.nodes[(n = f)]!);
      if (edge.offGround) offGround[offGround.length - 1] = true;
      offGround.push(edge.offGround);
    }
    return { line: line.reverse(), offGround: offGround.reverse(), roads };
  }
}

function push(h: [number, number][], v: [number, number]) {
  let i = h.push(v) - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (h[p]![0] <= h[i]![0]) break;
    [h[p], h[i]] = [h[i]!, h[p]!];
    i = p;
  }
}
function pop(h: [number, number][]): [number, number] {
  const top = h[0]!;
  const last = h.pop()!;
  if (h.length) {
    h[0] = last;
    for (let i = 0; ;) {
      let s = i;
      for (const c of [2 * i + 1, 2 * i + 2]) if (c < h.length && h[c]![0] < h[s]![0]) s = c;
      if (s === i) break;
      [h[s], h[i]] = [h[i]!, h[s]!];
      i = s;
    }
  }
  return top;
}

const heightTiles = new Map<string, Promise<Buffer>>();
async function heightM(p: LatLon): Promise<number> {
  const n = 2 ** HEIGHT_ZOOM;
  const r = (p.lat * Math.PI) / 180;
  const x = ((p.lon + 180) / 360) * n;
  const y = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  const key = `${Math.floor(x)}/${Math.floor(y)}`;
  let tile = heightTiles.get(key);
  if (!tile) {
    tile = (async () => {
      const file = join(CACHE, `h-${key.replace('/', '-')}.png`);
      if (!existsSync(file)) {
        const url = `https://elevation-tiles-prod.s3.amazonaws.com/terrarium/${HEIGHT_ZOOM}/${key}.png`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`height tile ${key}: ${res.status}`);
        writeFileSync(file, Buffer.from(await res.arrayBuffer()));
      }
      return sharp(readFileSync(file)).removeAlpha().raw().toBuffer();
    })();
    heightTiles.set(key, tile);
  }
  const px = await tile;
  const i = (Math.floor((y % 1) * 256) * 256 + Math.floor((x % 1) * 256)) * 3;
  return px[i]! * 256 + px[i + 1]! + px[i + 2]! / 256 - 32768;
}

const PASSES_M = 2000;

async function build(spec: RouteSpec) {
  const lats = spec.points.map((p) => p.near[0]);
  const lons = spec.points.map((p) => p.near[1]);
  const pad = 0.12;
  const bbox = [
    Math.min(...lons) - pad,
    Math.min(...lats) - pad,
    Math.max(...lons) + pad,
    Math.max(...lats) + pad,
  ].map((v) => v.toFixed(3));
  const file = join(CACHE, `${BUILD}-${bbox.join('_')}.pmtiles`);
  if (!existsSync(file))
    execFileSync(
      PMTILES,
      [
        'extract',
        `https://build.protomaps.com/${BUILD}.pmtiles`,
        file,
        `--bbox=${bbox.join(',')}`,
        '--minzoom=14',
        '--maxzoom=14',
      ],
      { stdio: 'ignore' },
    );
  const places = layer(file, 'places');
  const towns = spec.points.map((p) => town(places, p));
  const roads = new Roads(layer(file, 'roads'));
  const line: LatLon[] = [];
  const offGround: boolean[] = [];
  const used: Record<string, number> = {};
  // A town in between only decides which road to take. Going to its centre, or to the wrong side of a
  // divided road, would add a detour or a U-turn, so it is left out when the road passes it anyway.
  let legs = towns.slice(1).map((t, i) => roads.route(towns[i]!, t));
  for (let i = 1; i < towns.length - 1;) {
    const direct = roads.route(towns[i - 1]!, towns[i + 1]!);
    if (direct.line.some((p) => haversineM(p, towns[i]!) < PASSES_M)) {
      towns.splice(i, 1);
      legs = [...legs.slice(0, i - 1), direct, ...legs.slice(i + 1)];
    } else i++;
  }
  for (let i = 1; i < towns.length; i++) {
    const leg = legs[i - 1]!;
    line.push(...leg.line.slice(i === 1 ? 0 : 1));
    offGround.push(...leg.offGround.slice(i === 1 ? 0 : 1));
    for (const [k, m] of Object.entries(leg.roads)) used[k] = (used[k] ?? 0) + m;
  }
  const { points, distM } = resample(line, 100);
  // a point between two tunnel or bridge nodes gets its height from the road on both sides
  const nodeAt: number[] = [0];
  for (let i = 1; i < line.length; i++)
    nodeAt.push(nodeAt[i - 1]! + haversineM(line[i - 1]!, line[i]!));
  let n = 1;
  const known = await Promise.all(
    points.map((p, i) => {
      while (n < line.length - 1 && nodeAt[n]! < distM[i]!) n++;
      return offGround[n - 1] && offGround[n] ? null : heightM(p);
    }),
  );
  const heights = smooth(fillGaps(known)!, 2);
  return {
    slug: spec.slug,
    title: spec.title,
    summary: spec.summary,
    tags: spec.tags,
    roads: used,
    distanceM: Math.round(distM.at(-1)!),
    elevation: {
      gainM: Math.round(elevationGainM(heights)),
      maxM: Math.round(Math.max(...heights)),
      minM: Math.round(Math.min(...heights)),
      maxGradePct:
        Math.round(Math.min(MAX_GRADE_PCT, maxSustainedGradePct(distM, heights, 500)) * 10) / 10,
    },
    line: simplify(line, 4).map((p) => [+p.lon.toFixed(5), +p.lat.toFixed(5)]),
  };
}

const only = process.argv.slice(2);
const built = [];
let failed = 0;
for (const spec of ROUTES.filter((r) => !only.length || only.includes(r.slug))) {
  try {
    const { roads, ...r } = await build(spec);
    built.push(r);
    const top = Object.entries(roads)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
    console.warn(
      `${r.slug}: ${(r.distanceM / 1000).toFixed(1)} km, ${r.line.length} points, ` +
        `${JSON.stringify(r.elevation)} ${top.map(([k, m]) => `${k} ${(m / 1000).toFixed(1)}`).join(', ')}`,
    );
  } catch (e) {
    failed++;
    console.warn(`${spec.slug}: FAILED ${(e as Error).message}`);
  }
}
if (failed) process.exitCode = 1;
else if (!only.length)
  writeFileSync(
    OUT,
    `{"source":"OpenStreetMap contributors (ODbL 1.0), Protomaps build ${BUILD}","routes":[\n${built.map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`,
  );
