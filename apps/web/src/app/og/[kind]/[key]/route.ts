import type { NextRequest } from 'next/server';
import { missing, passOn } from '@/lib/proxy';

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ kind: string; key: string }> },
) {
  const { kind, key } = await ctx.params;
  return ['places', 'routes'].includes(kind) && /^[a-z0-9-]{1,80}$/.test(key)
    ? passOn(req, `/og/${kind}/${key}`)
    : missing();
}
