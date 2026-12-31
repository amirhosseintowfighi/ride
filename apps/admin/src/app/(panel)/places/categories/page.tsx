import type { Me, PlaceCategory } from '@ride/shared';
import { apiForRender, canWritePlaces } from '@/lib/session';
import { PageHead } from '@/components/ui';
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
    <main className="space-y-6">
      <PageHead title="دسته‌های مکان" />
      <CategoryRows rows={rows} canWrite={canWritePlaces(me)} />
    </main>
  );
}
