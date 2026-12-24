import type { NextRequest } from 'next/server';
import { staffFile, UUID } from '@/lib/staffFile';

const SIZES = new Set(['original', 'medium', 'thumb']);

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string; size: string }> },
) {
  const { id, size } = await ctx.params;
  if (!UUID.test(id) || !SIZES.has(size)) return new Response(null, { status: 404 });
  return staffFile(`/admin/photos/${id}/file/${size}`);
}
