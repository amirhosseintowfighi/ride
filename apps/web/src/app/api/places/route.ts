import type { NextRequest } from 'next/server';
import { passOn } from '@/lib/proxy';

export const GET = (req: NextRequest) => passOn(req, `/map/places${req.nextUrl.search}`);
