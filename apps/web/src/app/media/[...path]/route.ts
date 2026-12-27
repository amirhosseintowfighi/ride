import type { NextRequest } from 'next/server';
import { missing, passOn } from '@/lib/proxy';

const PUBLIC =
  /^(photos\/[0-9a-f-]{36}\/(thumb|medium)|route-photos\/[0-9a-f-]{36}\/(thumb|medium)|reviews\/[0-9a-f-]{36})$/;

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const path = (await ctx.params).path.join('/');
  return PUBLIC.test(path) ? passOn(req, `/media/${path}`) : missing();
}
