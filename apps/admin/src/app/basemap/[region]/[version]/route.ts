import type { NextRequest } from 'next/server';
import { API_URL } from '@/lib/config';

/**
 * The map tiles of an offline pack, for the route editor: the same file the phones download, read in
 * small pieces. The browser itself never talks to the API.
 */
export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ region: string; version: string }> },
) {
  const { region, version } = await ctx.params;
  const range = req.headers.get('range');
  // only pieces: a whole pack is hundreds of megabytes
  if (!range || !/^[a-z0-9-]+$/.test(region) || !/^[a-z0-9-]+$/.test(version))
    return new Response(null, { status: 400 });
  const res = await fetch(`${API_URL}/packs/${region}/${version}/tiles.pmtiles`, {
    headers: { range },
    cache: 'no-store',
  });
  const headers = new Headers({ 'content-type': 'application/vnd.pmtiles' });
  for (const h of ['content-range', 'content-length', 'etag', 'accept-ranges']) {
    const v = res.headers.get(h);
    if (v) headers.set(h, v);
  }
  return new Response(res.body, { status: res.status, headers });
}
