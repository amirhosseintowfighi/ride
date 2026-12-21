import type { Me, PlaceCategory } from '@ride/shared';
import { redirect } from 'next/navigation';
import { apiForRender, canWritePlaces } from '@/lib/session';
import { createPlaceAction } from '../actions';
import { PlaceForm } from '../PlaceForm';

export default async function NewPlacePage() {
  const [me, categories] = await Promise.all([
    apiForRender<Me>('/me', '/places/new'),
    apiForRender<PlaceCategory[]>('/place-categories', '/places/new'),
  ]);
  if (!canWritePlaces(me)) redirect('/places');
  return (
    <main>
      <h1 className="mb-6 text-2xl font-bold">افزودن مکان</h1>
      <PlaceForm categories={categories} action={createPlaceAction} readOnly={false} />
    </main>
  );
}
