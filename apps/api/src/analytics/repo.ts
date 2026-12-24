import type { Analytics } from '@ride/shared';
import type { AppDeps } from '../deps';
import { Prisma } from '../generated/prisma/client';
import { hazardQueue } from '../hazards/repo';
import { TODAY } from '../lib/day';

/** `createdAt` columns are UTC without a zone; the dashboard counts Tehran days. */
const tehranDay = (column: Prisma.Sql) =>
  Prisma.sql`(${column} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Tehran')::date`;

/** Riders only: what staff do is not use of the app. Everything is counted when asked for. */
export async function analytics(
  { prisma, config }: Pick<AppDeps, 'prisma' | 'config'>,
  days: number,
): Promise<Analytics> {
  const from = Prisma.sql`${TODAY} - ${days - 1}::int`;
  const count = async (q: Prisma.Sql) => (await prisma.$queryRaw<{ n: number }[]>(q))[0]!.n;
  const [perDay, activeRiders, sharingRiders, routes, offered, checkout, paid, photos, reviews] =
    await Promise.all([
      prisma.$queryRaw<Analytics['days']>`
        SELECT d::date::text AS day,
          (SELECT COUNT(*)::int FROM "UserDay" a JOIN "User" u ON u.id = a."userId"
            WHERE a.day = d::date AND u.role = 'rider') AS "activeRiders",
          (SELECT COUNT(*)::int FROM "User" u
            WHERE u.role = 'rider' AND ${tehranDay(Prisma.sql`u."createdAt"`)} = d::date) AS "newRiders",
          (SELECT COUNT(*)::int FROM "RideTotal" r WHERE r.day = d::date) AS rides,
          (SELECT COALESCE(SUM(r."distanceM"), 0)::float8 / 1000 FROM "RideTotal" r
            WHERE r.day = d::date) AS km
        FROM generate_series((${from})::timestamp, (${TODAY})::timestamp, '1 day') d ORDER BY d`,
      count(Prisma.sql`SELECT COUNT(DISTINCT a."userId")::int AS n FROM "UserDay" a
        JOIN "User" u ON u.id = a."userId" WHERE a.day >= ${from} AND u.role = 'rider'`),
      count(Prisma.sql`SELECT COUNT(DISTINCT "userId")::int AS n FROM "RideTotal"
        WHERE day >= ${from}`),
      prisma.$queryRaw<Analytics['routes']>`
        SELECT r.id::text, r.title, COUNT(*)::int AS starts
        FROM "RouteStart" s JOIN "Route" r ON r.id = s."routeId"
        WHERE s.day >= ${from} GROUP BY r.id ORDER BY starts DESC, r.title LIMIT 10`,
      // the funnel counts riders, so someone who tries to pay three times is one
      count(Prisma.sql`SELECT COUNT(DISTINCT "userId")::int AS n FROM "PremiumOffer"
        WHERE day >= ${from}`),
      count(Prisma.sql`SELECT COUNT(DISTINCT "userId")::int AS n FROM "Checkout"
        WHERE ${tehranDay(Prisma.sql`"createdAt"`)} >= ${from}`),
      count(Prisma.sql`SELECT COUNT(DISTINCT "userId")::int AS n FROM "Checkout"
        WHERE status = 'paid' AND ${tehranDay(Prisma.sql`"createdAt"`)} >= ${from}`),
      prisma.placePhoto.count({ where: { moderation: 'pending' } }),
      Promise.all([
        prisma.routeReview.count({ where: { moderation: 'pending' } }),
        prisma.placeReview.count({ where: { moderation: 'pending' } }),
      ]).then(([a, b]) => a + b),
    ]);
  const hazards = (await hazardQueue(prisma, 'waiting', 0, 1)).total;
  return {
    days: perDay,
    activeRiders,
    sharingRiders,
    routes,
    funnel: { offered, checkout, paid, test: config.PAYMENT_PROVIDER === 'mock' },
    waiting: { photos, reviews, hazards },
  };
}
