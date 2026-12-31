import type { Me, PlaceCategory } from '@ride/shared';
import { redirect } from 'next/navigation';
import { apiForRender, canWritePlaces } from '@/lib/session';
import { PageHead } from '@/components/ui';
import { createPlaceAction } from '../actions';
import { PlaceForm } from '../PlaceForm';

export default async function NewPlacePage() {
  const [me, categories] = await Promise.all([
    apiForRender<Me>('/me', '/places/new'),
    apiForRender<PlaceCategory[]>('/place-categories', '/places/new'),
  ]);
  if (!canWritePlaces(me)) redirect('/places');
  return (
    <main className="space-y-6">
      <PageHead title="افزودن مکان" />
      <PlaceForm categories={categories} action={createPlaceAction} readOnly={false} />
    </main>
  );
}
