import 'server-only';
import { cookies } from 'next/headers';
import { rawApi, refreshSession } from './session';

export const UUID = /^[0-9a-f-]{36}$/;

/** Staff-only files (incl. pending ones) through the BFF, so the token stays in the cookie. */
export async function staffFile(path: string): Promise<Response> {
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
