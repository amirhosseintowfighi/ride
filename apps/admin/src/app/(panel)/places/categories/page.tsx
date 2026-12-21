import type { Me, PlaceCategory } from '@ride/shared';
import { apiForRender, canWritePlaces } from '@/lib/session';
import { CategoryRows } from './CategoryRows';

export default async function CategoriesPage() {
  const [me, rows] = await Promise.all([
    apiForRender<Me>('/me', '/places/categories'),
    apiForRender<(PlaceCategory & { placeCount: number })[]>(
      '/admin/place-categories',
      '/places/categories',
    ),
  ]);
  return (
    <main>
      <h1 className="mb-6 text-2xl font-bold">دسته‌های مکان</h1>
      <CategoryRows rows={rows} canWrite={canWritePlaces(me)} />
    </main>
  );
}
