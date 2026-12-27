import type { NextRequest } from 'next/server';
import { missing, passOn } from '@/lib/proxy';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return /^[0-9a-f-]{36}$/.test(id) ? passOn(req, `/places/${id}/events`) : missing();
}
