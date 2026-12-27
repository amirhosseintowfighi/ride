import { normalizeFa, SETTLEMENT_FA, type GeocodeAnswer, type SearchAnswer } from '@ride/shared';
import type { NextRequest } from 'next/server';
import { getCategories } from '@/lib/api';
import { API_URL } from '@/lib/config';
import { forVisitor } from '@/lib/visitor';

export interface FoundPoint {
  name: string;
  detail: string;
  sponsored?: boolean;
  lat: number;
  lon: number;
}

/** Points for a trip: our own data first, and the address service when it has no such name. */
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 80);
  if (!q) return Response.json([]);
  const ask = async <T>(path: string): Promise<T | null> => {
    const res = await fetch(`${API_URL}${path}?q=${encodeURIComponent(q)}`, {
      headers: forVisitor(req.headers),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    }).catch(() => null);
    return res?.ok ? ((await res.json()) as T) : null;
  };
  const [ours, categories] = await Promise.all([ask<SearchAnswer>('/search'), getCategories()]);
  const points: FoundPoint[] = (ours?.hits ?? []).slice(0, 8).map((h) => ({
    name: h.name,
    detail:
      h.kind === 'settlement'
        ? SETTLEMENT_FA[h.settlement]
        : (categories.find((c) => c.key === h.category)?.nameFa ?? ''),
    sponsored: h.kind === 'place' && h.sponsored !== null,
    lat: h.lat,
    lon: h.lon,
  }));
  if (!points.some((p) => normalizeFa(p.name) === normalizeFa(q))) {
    const more = await ask<GeocodeAnswer>('/geocode');
    if (!ours && !more) return Response.json(null, { status: 502 });
    points.push(
      ...(more?.hits ?? []).map((h) => ({
        name: h.name,
        detail: more!.provider === 'mock' ? 'جای تقریبی، فقط برای نمایش' : (h.region ?? ''),
        lat: h.lat,
        lon: h.lon,
      })),
    );
  }
  return Response.json(points, { headers: { 'cache-control': 'no-store' } });
}
