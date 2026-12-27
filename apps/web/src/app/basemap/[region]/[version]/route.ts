import type { NextRequest } from 'next/server';
import { missing, passOn } from '@/lib/proxy';

/** Map tiles, read in small pieces from the files the phones download; "overview" = all of Iran. */
export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ region: string; version: string }> },
) {
  const { region, version } = await ctx.params;
  // only pieces: a whole pack can be hundreds of megabytes
  if (!req.headers.get('range')) return new Response(null, { status: 400 });
  if (region === 'overview' && /^[a-z0-9-]+\.pmtiles$/.test(version))
    return passOn(req, `/basemap/${version}`);
  if (!/^[a-z0-9-]+$/.test(region) || !/^[a-z0-9-]+$/.test(version)) return missing();
  return passOn(req, `/packs/${region}/${version}/tiles.pmtiles`);
}
