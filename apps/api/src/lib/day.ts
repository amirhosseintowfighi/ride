import { Prisma } from '../generated/prisma/client';

/** Today in Tehran, for everything counted per day. */
export const TODAY = Prisma.sql`(now() AT TIME ZONE 'Asia/Tehran')::date`;
