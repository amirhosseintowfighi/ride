import { routePoints, type Me, type MotorcycleModel, type UserMotorcycle } from '@ride/shared';
import type { Metadata } from 'next';
import { getBasemaps, getModels, getRoute } from '@/lib/api';
import { session } from '@/lib/session';
import { Planner, type Bike } from './Planner';

export const metadata: Metadata = {
  title: 'برنامه‌ریزی سفر با موتور',
  description:
    'مسیر موتورسواری با نقطه‌های خودت: مسافت، سختی، ارتفاع، بنزین و هوای راه. بدون آزادراه.',
  alternates: { canonical: '/plan' },
};

const modelName = (m: Pick<MotorcycleModel, 'make' | 'model'>) => `${m.make} ${m.model}`;

export default async function PlanPage({
  searchParams,
}: {
  searchParams: Promise<{ route?: string }>;
}) {
  const { route: slug } = await searchParams;
  const route = typeof slug === 'string' ? await getRoute(slug) : null;
  const here = route ? `/plan?route=${route.slug}` : '/plan';
  const me = await session.apiIfSignedIn<Me>('/me', here);
  const [garage, models, basemaps] = await Promise.all([
    me ? session.apiIfSignedIn<UserMotorcycle[]>('/me/motorcycles', here) : null,
    getModels(),
    getBasemaps(),
  ]);
  const bikes: Bike[] = [
    ...(garage ?? []).map((b) => ({
      key: `bike:${b.id}`,
      name: b.nickname ?? modelName(b.model),
      tankL: b.tankOverrideL ?? b.model.tankL,
      own: true,
    })),
    ...models.map((m) => ({
      key: `model:${m.id}`,
      name: `${modelName(m)} (${m.yearFrom.toLocaleString('fa-IR', { useGrouping: false })})`,
      tankL: m.tankL,
      own: false,
    })),
  ];
  return (
    <Planner
      key={here}
      here={here}
      route={
        route && route.line.length > 1
          ? { title: route.title, points: routePoints(route.line) }
          : null
      }
      bikes={bikes}
      basemaps={basemaps}
      signedIn={me !== null}
    />
  );
}
