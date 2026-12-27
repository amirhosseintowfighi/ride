import type { NextRequest } from 'next/server';
import { passOn } from '@/lib/proxy';

export const POST = (req: NextRequest) => passOn(req, '/sponsored-places/events');
