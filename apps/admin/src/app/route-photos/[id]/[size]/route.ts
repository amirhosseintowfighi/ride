import type { NextRequest } from 'next/server';
import { staffFile, UUID } from '@/lib/staffFile';

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string; size: string }> },
) {
  const { id, size } = await ctx.params;
  if (!UUID.test(id) || !['thumb', 'medium'].includes(size))
    return new Response(null, { status: 404 });
  return staffFile(`/admin/media/route-photos/${id}/${size}`);
}
