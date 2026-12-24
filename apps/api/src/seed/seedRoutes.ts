import { resample } from '@ride/geo';
import { randomUUID } from 'node:crypto';
import { facts, toPoints, type Heights } from '../curated/evaluate';
import { setLine } from '../curated/repo';
import type { PrismaClient } from '../db/client';
import { STEP_M } from '../trips/plan';
import data from './routes.json' with { type: 'json' };

interface SeedRoute {
  slug: string;
  title: string;
  summary: string;
  tags: string[];
  elevation: Heights;
  line: [number, number][];
}

/**
 * Real roads from OpenStreetMap (scripts/build-seed-routes.ts, D-054), published as source "seed".
 * A route an admin has edited or archived is never overwritten. Returns the number of seed routes.
 */
export async function seedRoutes(prisma: PrismaClient): Promise<number> {
  const routes = data.routes as unknown as SeedRoute[];
  for (const r of routes) {
    const text = { title: r.title, summary: r.summary, tags: r.tags };
    const f = facts(resample(toPoints(r.line), STEP_M), r.elevation, {
      unpavedShare: null,
      remotenessKm: null,
    });
    await prisma.$transaction(async (tx) => {
      const old = await tx.route.findUnique({ where: { slug: r.slug } });
      if (old && old.source !== 'seed') return;
      const id = old?.id ?? randomUUID();
      if (old) await tx.route.update({ where: { id }, data: text });
      else await tx.route.create({ data: { ...text, id, slug: r.slug, source: 'seed' } });
      await setLine(tx, id, r.line, f);
      if (!old)
        await tx.route.update({
          where: { id },
          data: { status: 'published', publishedAt: new Date() },
        });
    });
  }
  return routes.length;
}
