import { ApiError } from '@ride/bff';
import type { SavedTrip } from '@ride/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { TripView } from '@/components/TripView';
import { Page } from '@/components/ui';
import { getBasemaps } from '@/lib/api';
import { SITE_URL } from '@/lib/config';
import { session } from '@/lib/session';
import { DeleteTrip, ShareTrip } from './TripActions';

type Props = { params: Promise<{ id: string }> };

const getTrip = cache(async (id: string) => {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  try {
    return await session.apiForRender<SavedTrip>(`/trips/${id}`, `/account/trips/${id}`);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) return null;
    throw e;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await getTrip((await params).id))?.title ?? 'سفر' };
}

export default async function TripPage({ params }: Props) {
  const trip = await getTrip((await params).id);
  if (!trip) notFound();
  return (
    <Page title={trip.title} wide>
      <TripView plan={trip.plan} basemaps={await getBasemaps()}>
        <ShareTrip id={trip.id} url={trip.shareSlug && `${SITE_URL}/t/${trip.shareSlug}`} />
        <DeleteTrip id={trip.id} />
      </TripView>
    </Page>
  );
}
