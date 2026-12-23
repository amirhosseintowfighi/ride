/** Stand-ins that answer in the formats the real services document. Tests only. */
import { haversineM, lerp } from '@ride/geo';
import type { LatLon } from '@ride/shared';

export type FakeFetch = typeof fetch & { calls: { url: URL; headers: Headers }[] };

export function fakeFetch(answer: (url: URL, headers: Headers) => unknown): FakeFetch {
  const calls: FakeFetch['calls'] = [];
  const f = (async (input: string | URL, init?: RequestInit) => {
    const url = new URL(input);
    const headers = new Headers(init?.headers);
    calls.push({ url, headers });
    const body = await answer(url, headers);
    return body instanceof Response ? body : Response.json(body);
  }) as unknown as FakeFetch;
  f.calls = calls;
  return f;
}

export function encodePolyline(points: LatLon[]): string {
  let out = '';
  let prev = [0, 0];
  for (const p of points) {
    const now = [Math.round(p.lat * 1e5), Math.round(p.lon * 1e5)];
    for (const k of [0, 1]) {
      const d = now[k]! - prev[k]!;
      let v = d < 0 ? ~(d << 1) : d << 1;
      while (v >= 0x20) {
        out += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
        v >>= 5;
      }
      out += String.fromCharCode(v + 63);
    }
    prev = now;
  }
  return out;
}

const parse = (s: string): LatLon => {
  const [lat, lon] = s.split(',').map(Number);
  return { lat: lat!, lon: lon! };
};

export interface NeshanStep {
  name: string;
  type: string;
  modifier?: string;
  points: LatLon[];
}

/** One route in the documented v4 shape. `legs` = steps without the closing `arrive`. */
export function neshanRoute(legs: NeshanStep[][]) {
  const all = legs.flat().flatMap((s) => s.points);
  const measure = (pts: LatLon[]) =>
    pts.slice(1).reduce((m, p, i) => m + haversineM(pts[i]!, p), 0);
  const value = (v: number) => ({ value: Math.round(v), text: `${Math.round(v)}` });
  return {
    overview_polyline: { points: encodePolyline([all[0]!, all.at(-1)!]) },
    legs: legs.map((steps) => {
      const m = steps.reduce((t, s) => t + measure(s.points), 0);
      const end = steps.at(-1)!.points.at(-1)!;
      return {
        summary: 'خیابان',
        distance: value(m),
        duration: value(m / 15),
        steps: [
          ...steps.map((s) => ({
            name: s.name,
            instruction: 'ادامه دهید',
            bearing_after: 10,
            type: s.type,
            ...(s.modifier ? { modifier: s.modifier } : {}),
            distance: value(measure(s.points)),
            duration: value(measure(s.points) / 15),
            polyline: encodePolyline(s.points),
            start_location: [s.points[0]!.lon, s.points[0]!.lat],
          })),
          {
            name: '',
            instruction: 'به مقصد رسیدید',
            bearing_after: 0,
            type: 'arrive',
            distance: { value: 0, text: '' },
            duration: { value: 0, text: '' },
            polyline: encodePolyline([end]),
            start_location: [end.lon, end.lat],
          },
        ],
      };
    }),
  };
}

/** Neshan's direction, search and reverse services, joined by straight roads */
export function neshanStandIn(): FakeFetch {
  return fakeFetch((url) => {
    const q = url.searchParams;
    if (url.pathname === '/v4/direction') {
      const stops = [
        q.get('origin')!,
        ...(q.get('waypoints')?.split('|') ?? []),
        q.get('destination')!,
      ].map(parse);
      const legs = stops.slice(1).map((b, i): NeshanStep[] => {
        const a = stops[i]!;
        const mid = lerp(a, b, 0.5);
        return [
          { name: 'جاده', type: 'depart', points: [a, lerp(a, b, 0.25), mid] },
          { name: 'جاده', type: 'continue', modifier: 'straight', points: [mid, b] },
        ];
      });
      const route = neshanRoute(legs);
      return { routes: q.get('alternative') === 'true' ? [route, route] : [route] };
    }
    if (url.pathname === '/v1/search') {
      const hit = 'ماسوله'.includes(q.get('term')!);
      const items = hit
        ? [
            {
              title: 'ماسوله',
              address: 'گیلان، فومن',
              region: 'فومن، گیلان',
              type: 'village',
              category: 'region',
              location: { x: 48.9896, y: 37.1547, z: 'NaN' },
            },
          ]
        : [];
      return { count: items.length, items };
    }
    if (url.pathname === '/v5/reverse') {
      const { lat } = parse(`${q.get('lat')},${q.get('lng')}`);
      return lat < 25
        ? Response.json({ code: 470, message: 'CoordinateParseError' }, { status: 470 })
        : { status: 'OK', formatted_address: 'ماسوله، گیلان', city: null, state: 'گیلان' };
    }
    return new Response('not found', { status: 404 });
  });
}

/** Open-Meteo forecast (hour h of the answer has value h) and elevation (value = latitude × 10) */
export function openMeteoStandIn(): FakeFetch {
  return fakeFetch((url) => {
    const q = url.searchParams;
    const lats = q.get('latitude')!.split(',').map(Number);
    if (url.pathname === '/v1/elevation') {
      if (lats.length > 100)
        return Response.json(
          { error: true, reason: 'Parameter must not exceed 100 coordinates.' },
          { status: 400 },
        );
      return { elevation: lats.map((l) => l * 10) };
    }
    const from = Date.parse(`${q.get('start_hour')}Z`) / 1000;
    const to = Date.parse(`${q.get('end_hour')}Z`) / 1000;
    const time = Array.from({ length: (to - from) / 3600 + 1 }, (_, i) => from + i * 3600);
    const answers = lats.map((_, loc) => ({
      hourly: {
        time,
        ...Object.fromEntries(
          q
            .get('hourly')!
            .split(',')
            .map((k) => [k, time.map((_, i) => loc * 100 + i)]),
        ),
      },
    }));
    return answers.length === 1 ? answers[0] : answers;
  });
}
