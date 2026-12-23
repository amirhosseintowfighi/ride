/** One pass over the real Neshan services, answering what D-046 left open. CLI: scripts/providers-check.ts */
import type { LatLon } from '@ride/shared';
import { BANNED_MIN_M, namedMotorwayM } from '../trips/plan';
import { NeshanGeocodingProvider } from './geocoding';
import { NeshanRoutingProvider, type RouteResult } from './routing';

const TEHRAN = { lat: 35.6892, lon: 51.389 };
const KARAJ = { lat: 35.84, lon: 50.9391 };
const CHALUS = { lat: 36.655, lon: 51.4204 };
const RAMSAR = { lat: 36.9031, lon: 50.6583 };
const MASULEH = { lat: 37.1546, lon: 48.9867 };

export interface NeshanCall {
  name: string;
  service: string;
  params: Record<string, string>;
  /** null = no answer */
  status: number | null;
  ms: number;
  body: unknown;
}
export interface CheckedRoute {
  trip: string;
  type: 'motorcycle' | 'car';
  distanceKm: number;
  maneuvers: number;
  /** metres on roads named آزادراه */
  motorwayM: number;
  motorwayNames: string[];
  /** what planTrip would do with it (D-046) */
  dropped: boolean;
}
export interface NeshanReport {
  at: string;
  reachable: boolean;
  keyRefused: boolean;
  /** null = not learned */
  motorcycleAccepted: boolean | null;
  alternatives: boolean | null;
  /** checks that failed, in the adapter's own words */
  failures: string[];
  found: Record<string, string>;
  routes: CheckedRoute[];
  medianMs: number;
  slowestMs: number;
  errorRate: number;
  calls: NeshanCall[];
}

const KEY_CODES = [480, 483, 484, 485];

export async function checkNeshan(
  apiKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<NeshanReport> {
  const calls: NeshanCall[] = [];
  let current = '';
  const recorder =
    (force?: 'car'): typeof fetch =>
    async (input, init) => {
      const url = new URL(String(input));
      if (force) url.searchParams.set('type', force);
      const call: NeshanCall = {
        name: current,
        service: url.pathname.split('/').at(-1)!,
        params: Object.fromEntries(url.searchParams),
        status: null,
        ms: 0,
        body: null,
      };
      calls.push(call);
      const started = performance.now();
      try {
        const res = await fetchFn(url, init);
        const text = await res.text();
        call.status = res.status;
        try {
          call.body = JSON.parse(text);
        } catch {
          call.body = text.slice(0, 500);
        }
        return new Response(text, { status: res.status, headers: res.headers });
      } finally {
        call.ms = Math.round(performance.now() - started);
      }
    };

  const failures: string[] = [];
  const found: Record<string, string> = {};
  const routes: CheckedRoute[] = [];
  const places = new NeshanGeocodingProvider(apiKey, recorder());
  const routing = {
    motorcycle: new NeshanRoutingProvider(apiKey, recorder()),
    car: new NeshanRoutingProvider(apiKey, recorder('car')),
  };

  const search = (text: string, near?: LatLon) => async () => {
    const [first] = await places.search({ text, near });
    if (!first) throw new Error('no results');
    found[current] = `${first.name} (${first.region ?? '?'}) ${at(first.location)}`;
  };
  const reverse = (p: LatLon) => async () => {
    const hit = await places.reverse(p);
    if (!hit) throw new Error('no address');
    found[current] = hit.name;
  };
  const route = (type: 'motorcycle' | 'car', waypoints: LatLon[]) => async () => {
    const got = await routing[type].route({
      waypoints,
      avoidMotorway: true,
      avoidTrunk: false,
      avoidUnpaved: false,
      avoidFerries: true,
      alternatives: 2,
    });
    const fellBack = got[0]?.warnings.includes('motorcycle_profile_not_supported');
    routes.push(...got.map((r) => checked(current, fellBack ? 'car' : type, r)));
  };
  const steps: [string, () => Promise<void>][] = [
    ['search ماسوله', search('ماسوله')],
    ['search پمپ بنزین near Tehran', search('پمپ بنزین', TEHRAN)],
    ['search چابهار', search('چابهار')],
    ['reverse Masuleh', reverse(MASULEH)],
    ['reverse Tehran', reverse(TEHRAN)],
    ['Tehran-Chalus-Ramsar, motorcycle', route('motorcycle', [TEHRAN, CHALUS, RAMSAR])],
    // آزادراه تهران - کرج is the shortest way there, so this pair shows what the profile does with it
    ['Tehran-Karaj, motorcycle', route('motorcycle', [TEHRAN, KARAJ])],
    ['Tehran-Karaj, car', route('car', [TEHRAN, KARAJ])],
    ['Tehran-Chalus, motorcycle', route('motorcycle', [TEHRAN, CHALUS])],
  ];
  let reachable = true;
  let keyRefused = false;
  for (const [name, run] of steps) {
    current = name;
    await run().catch((e: Error) => failures.push(`${name}: ${e.message}`));
    if (calls.every((c) => c.status === null)) reachable = false;
    keyRefused = calls.some((c) => c.status !== null && KEY_CODES.includes(c.status));
    if (!reachable || keyRefused) break;
  }

  const asked = calls.filter((c) => c.service === 'direction' && c.params.type === 'motorcycle');
  const accepted = asked.some((c) => c.status === 200);
  const refused = asked.some((c) => c.status === 400);
  const many = calls
    .filter((c) => c.service === 'direction' && c.status === 200)
    .map((c) => (c.body as { routes?: unknown[] }).routes?.length ?? 0);
  const ms = calls.map((c) => c.ms).sort((a, b) => a - b);
  return {
    at: new Date().toISOString(),
    reachable,
    keyRefused,
    motorcycleAccepted: accepted ? true : refused ? false : null,
    alternatives: many.length ? many.some((n) => n > 1) : null,
    failures,
    found,
    routes,
    medianMs: ms[Math.floor(ms.length / 2)] ?? 0,
    slowestMs: ms.at(-1) ?? 0,
    errorRate: calls.filter((c) => c.status !== 200).length / Math.max(1, calls.length),
    calls,
  };
}

const at = (p: LatLon) => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`;

function checked(trip: string, type: CheckedRoute['type'], r: RouteResult): CheckedRoute {
  const names = r.maneuvers.map((m) => m.roadName ?? '');
  const motorwayM = Math.round(namedMotorwayM(r));
  return {
    trip,
    type,
    distanceKm: Math.round(r.distanceM / 100) / 10,
    maneuvers: r.maneuvers.length,
    motorwayM,
    motorwayNames: [...new Set(names.filter((n) => /[اآ]زاد[\s\u200c]*راه/.test(n)))],
    dropped: motorwayM >= BANNED_MIN_M,
  };
}

const answer = (v: boolean | null) => (v === null ? 'not learned' : v ? 'yes' : 'NO');

/** Markdown, for the terminal and the job summary */
export function reportText(r: NeshanReport): string {
  const lines = [`# Neshan live check, ${r.at}`, ''];
  if (!r.reachable)
    lines.push('**Neshan is not reachable from here.** Nothing else was tried.', '');
  if (r.keyRefused) {
    const status = r.calls.at(-1)?.status;
    lines.push(`**Key refused** (code ${status}). Nothing else was tried.`, '');
  }
  lines.push(
    '| Question | Answer |',
    '|---|---|',
    `| Motorcycle type accepted | ${answer(r.motorcycleAccepted)} |`,
    `| Alternatives returned | ${answer(r.alternatives)} |`,
    `| Calls | ${r.calls.length}, ${Math.round(r.errorRate * 100)} % without a normal answer |`,
    `| Time per call | median ${r.medianMs} ms, slowest ${r.slowestMs} ms |`,
    '',
    '| Route | Profile | km | Steps | On آزادراه | We |',
    '|---|---|---|---|---|---|',
    ...r.routes.map(
      (x) =>
        `| ${x.trip} | ${x.type} | ${x.distanceKm} | ${x.maneuvers} | ` +
        `${x.motorwayM} m ${x.motorwayNames.join('، ')} | ${x.dropped ? 'drop it' : 'keep it'} |`,
    ),
    '',
    ...Object.entries(r.found).map(([k, v]) => `- ${k}: ${v}`),
    ...r.failures.map((f) => `- **FAILED** ${f}`),
  );
  return lines.join('\n');
}
