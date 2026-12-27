import type { NextRequest } from 'next/server';
import { session } from '@/lib/session';

/** A plan costs calls to other services, and can take a while. */
const TIMEOUT_MS = 30_000;

/** For everybody; with a session it is the rider's own, with the bikes of the garage. */
export async function POST(req: NextRequest) {
  const body = await req.text();
  if (body.length > 4096) return new Response(null, { status: 413 });
  let res: Response;
  try {
    res = await session.callAsAnybody('/trips/plan', {
      method: 'POST',
      body,
      timeoutMs: TIMEOUT_MS,
    });
  } catch {
    return Response.json({ error: 'routing_unavailable' }, { status: 502 });
  }
  return new Response(res.body, {
    status: res.status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}
