import 'server-only';
import type { NextRequest } from 'next/server';
import { API_URL } from './config';
import { forVisitor } from './visitor';

const PASS = [
  'content-type',
  'content-length',
  'content-range',
  'accept-ranges',
  'cache-control',
  'etag',
  'retry-after',
];

/** One call of the browser, passed on to the API. Callers check the path; nothing else is copied. */
export async function passOn(req: NextRequest, path: string): Promise<Response> {
  const headers: Record<string, string> = forVisitor(req.headers);
  for (const h of ['range', 'if-range']) {
    const v = req.headers.get(h);
    if (v) headers[h] = v;
  }
  const body = req.method === 'POST' ? await req.text() : undefined;
  if (body !== undefined) headers['content-type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(API_URL + path, { method: req.method, headers, body, cache: 'no-store' });
  } catch {
    return new Response(null, { status: 502 });
  }
  const out = new Headers();
  for (const h of PASS) {
    const v = res.headers.get(h);
    // fetch has already unpacked the body, its length may differ
    if (v && !(h === 'content-length' && res.headers.has('content-encoding'))) out.set(h, v);
  }
  return new Response(res.body, { status: res.status, headers: out });
}
export const missing = () => new Response(null, { status: 404 });
