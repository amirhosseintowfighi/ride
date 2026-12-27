import { ApiError } from '@ride/bff';
import type { Payment } from '@ride/shared';
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { session } from '@/lib/session';

/** The bank sends the payer here. What the address says is not believed: the API asks the provider. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = encodeURIComponent((await params).id);
  const { pathname, search, searchParams } = req.nextUrl;
  const result = Object.fromEntries(
    ['Authority', 'Status'].flatMap((k) => {
      const v = searchParams.get(k);
      return v ? [[k, v.slice(0, 200)]] : [];
    }),
  );
  let to: string;
  try {
    const p = await session.apiForAction<Payment>(
      `/business/payments/${id}/confirm`,
      // they ask another server in turn, which may take its time
      { method: 'POST', body: JSON.stringify({ result }), timeoutMs: 20_000 },
      `/account/login?next=${encodeURIComponent(pathname + search)}`,
    );
    to = `/business/sponsorship/${p.campaignId}${p.status === 'failed' ? '?unpaid=1' : ''}`;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) to = '/business/sponsorship';
    else if (e instanceof ApiError || (e instanceof Error && e.name === 'TimeoutError'))
      to = `/business/pay/${id}`; // still open; that page says so
    else throw e; // Next's own redirects come through here too
  }
  redirect(to);
}
