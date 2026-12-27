import type { NextRequest } from 'next/server';
import { missing, passOn } from '@/lib/proxy';

/** The only two pages of the web with an ad. The other slots of the phone are personal pages. */
const SLOTS = ['route_detail', 'place_detail'];
type Ctx = { params: Promise<{ slot: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  const { slot } = await ctx.params;
  return SLOTS.includes(slot) ? passOn(req, `/ads/${slot}`) : missing();
}
export async function POST(req: NextRequest, ctx: Ctx) {
  const { slot } = await ctx.params;
  return SLOTS.includes(slot) ? passOn(req, `/ads/${slot}/events`) : missing();
}
