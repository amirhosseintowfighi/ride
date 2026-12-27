import type { Metadata } from 'next';
import { getBasemaps, getCategories } from '@/lib/api';
import { MapView } from './MapView';

export const metadata: Metadata = {
  title: 'نقشه‌ی موتورسواری ایران',
  description: 'پمپ‌بنزین، تعمیرگاه، اقامتگاه، رستوران و دیدنی‌ها روی نقشه‌ی ایران.',
  alternates: { canonical: '/map' },
};

type Query = Record<'at' | 'category' | 'place', string | undefined>;

export default async function MapPage({ searchParams }: { searchParams: Promise<Query> }) {
  const { at, category, place } = await searchParams;
  const [lat, lon, zoom] = String(at ?? '')
    .split(',')
    .map(Number);
  const ok = lat! > 24 && lat! < 41 && lon! > 43 && lon! < 65;
  const [basemaps, categories] = await Promise.all([getBasemaps(), getCategories()]);
  return (
    <>
      <h1 className="sr-only">نقشه</h1>
      <MapView
        basemaps={basemaps}
        categories={categories}
        category={categories.some((c) => c.key === category) ? category! : null}
        place={typeof place === 'string' ? place : null}
        start={ok ? { center: [lon!, lat!], zoom: zoom! > 0 && zoom! < 19 ? zoom! : 12 } : null}
      />
    </>
  );
}
