import type { AdminPlace, AdsOverview, Me, PlaceCategory } from '@ride/shared';
import { EMERGENCY_CATEGORIES } from '@ride/shared';
import { notFound } from 'next/navigation';
import { ApiError, apiForRender, canWriteAds, canWritePlaces } from '@/lib/session';
import { deletePlaceAction, updatePlaceAction, uploadPhotoAction } from '../actions';
import { SOURCE_FA } from '../fields';
import { SponsorPanel } from '../../ads/SponsorPanel';
import { PhotoPanel } from '../PhotoPanel';
import { PlaceForm } from '../PlaceForm';

export default async function EditPlacePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const here = `/places/${id}`;
  const [me, categories, ads] = await Promise.all([
    apiForRender<Me>('/me', here),
    apiForRender<PlaceCategory[]>('/place-categories', here),
    apiForRender<AdsOverview>('/admin/ads', here),
  ]);
  let place: AdminPlace;
  try {
    place = await apiForRender<AdminPlace>(`/admin/places/${id}`, here);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  }
  const canWrite = canWritePlaces(me);
  return (
    <main className="space-y-10">
      <div>
        <h1 className="text-2xl font-bold">{place.name}</h1>
        <p className="mt-1 text-sm text-zinc-500">
          منبع: {SOURCE_FA[place.source]}
          {place.osmId && (
            <>
              {' · '}
              <a
                href={`https://www.openstreetmap.org/${place.osmId}`}
                dir="ltr"
                className="underline"
                rel="noreferrer"
                target="_blank"
              >
                {place.osmId}
              </a>{' '}
              (© OpenStreetMap contributors, ODbL)
            </>
          )}
        </p>
        {place.source === 'osm' && canWrite && (
          <p className="mt-1 text-sm text-zinc-500">
            با ذخیره‌ی تغییرات، این مکان «ادمین» می‌شود و ورود دوباره‌ی داده‌ی OSM آن را بازنویسی
            نمی‌کند.
          </p>
        )}
      </div>
      <PlaceForm
        place={place}
        categories={categories}
        action={updatePlaceAction.bind(null, id)}
        deleteAction={deletePlaceAction.bind(null, id)}
        readOnly={!canWrite}
      />
      {!EMERGENCY_CATEGORIES.includes(place.categoryKey) && (
        <SponsorPanel
          placeId={id}
          now={ads.places.find((p) => p.placeId === id) ?? null}
          canWrite={canWriteAds(me)}
        />
      )}
      <PhotoPanel
        photos={place.photos}
        upload={uploadPhotoAction.bind(null, id)}
        placeId={id}
        canWrite={canWrite}
      />
    </main>
  );
}
