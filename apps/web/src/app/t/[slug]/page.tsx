import {
  durationFa,
  FACTOR_FA,
  formatNumberFa,
  kmFa,
  planCreditsFa,
  WARNING_FA,
  type PlanWarning,
} from '@ride/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ElevationChart } from '@/components/ElevationChart';
import LineMap from '@/components/LineMap';
import { DifficultyFactors, Facts, Note, outOfTen, Page } from '@/components/ui';
import { getBasemaps, getSharedTrip } from '@/lib/api';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const trip = await getSharedTrip((await params).slug);
  // for the people it was sent to, not for search engines
  return {
    title: trip?.title ?? 'سفر',
    robots: { index: false, follow: false },
    ...(trip && {
      description: `${kmFa(trip.distanceM)}، حدود ${durationFa(trip.durationS)}`,
      openGraph: {
        title: trip.title,
        description: `${kmFa(trip.distanceM)}، حدود ${durationFa(trip.durationS)}`,
      },
    }),
  };
}

const SHOWN: PlanWarning[] = [
  'mock_geometry',
  'mock_elevation',
  'motorway_unchecked',
  'motorcycle_profile_not_supported',
];

/** What a rider shared from the phone: the road, not the rider, the bike or the day. */
export default async function SharedTripPage({ params }: Props) {
  const trip = await getSharedTrip((await params).slug);
  if (!trip) notFound();
  const { elevation, profile } = trip;
  return (
    <Page title={trip.title}>
      {SHOWN.filter((w) => trip.warnings.includes(w)).map((w) => (
        <Note key={w}>{WARNING_FA[w]}</Note>
      ))}
      <LineMap line={trip.geometry as [number, number][]} basemaps={await getBasemaps()} />
      <Facts
        items={[
          ['مسافت', kmFa(trip.distanceM)],
          ['زمان روی موتور', durationFa(trip.durationS)],
          ['سختی', outOfTen(trip.difficulty.score)],
          ...(elevation
            ? ([
                ['سربالایی', `${formatNumberFa(Math.round(elevation.gainM))} متر`],
                ['بلندترین نقطه', `${formatNumberFa(Math.round(elevation.maxM))} متر`],
              ] as const)
            : []),
        ]}
      />
      {profile.elevationM && (
        <ElevationChart distM={profile.distM} elevationM={profile.elevationM} />
      )}
      <DifficultyFactors
        factors={trip.difficulty.breakdown.map((f) => ({
          key: f.key,
          name: FACTOR_FA[f.key] ?? f.key,
          sub: f.sub,
        }))}
      />
      <p className="text-sm text-dust">
        زمان و سختی تخمینی است. وضع راه را پیش از حرکت بپرس. {planCreditsFa(trip).join('، ')}
      </p>
    </Page>
  );
}
