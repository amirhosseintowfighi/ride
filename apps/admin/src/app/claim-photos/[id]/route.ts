import type { NextRequest } from 'next/server';
import { staffFile, UUID } from '@/lib/staffFile';

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return UUID.test(id)
    ? staffFile(`/admin/claim-photos/${id}/file`)
    : new Response(null, { status: 404 });
}
