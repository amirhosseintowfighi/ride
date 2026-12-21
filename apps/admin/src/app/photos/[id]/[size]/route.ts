import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { rawApi, refreshSession } from '@/lib/session';

const SIZES = new Set(['original', 'medium', 'thumb']);
const UUID = /^[0-9a-f-]{36}$/;

/** Staff-only photo files (incl. pending ones) through the BFF, so the token stays in the cookie. */
export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string; size: string }> },
) {
  const { id, size } = await ctx.params;
  if (!UUID.test(id) || !SIZES.has(size)) return new Response(null, { status: 404 });
  const path = `/admin/photos/${id}/file/${size}`;
  const token = async () => (await cookies()).get('ride_at')?.value;
  let res = await rawApi(path, { token: await token() });
  if (res.status === 401 && (await refreshSession()))
    res = await rawApi(path, { token: await token() });
  if (!res.ok || !res.body) return new Response(null, { status: res.status === 401 ? 401 : 404 });
  return new Response(res.body, {
    headers: {
      'content-type': res.headers.get('content-type') ?? 'application/octet-stream',
      'cache-control': 'private, no-store',
    },
  });
}
