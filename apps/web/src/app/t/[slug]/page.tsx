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
import {
  DifficultyFactors,
  Facts,
  Note,
  outOfTen,
  Page,
  PreviewMark,
  Section,
} from '@/components/ui';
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
    <Page title={trip.title} wide>
      <div className="space-y-5 lg:grid lg:grid-cols-[24rem_1fr] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8 lg:gap-y-5 lg:space-y-0">
        <div className="space-y-3">
          {SHOWN.filter((w) => trip.warnings.includes(w)).map((w) => (
            <Note key={w}>{WARNING_FA[w]}</Note>
          ))}
          {trip.warnings.includes('mock_geometry') && <PreviewMark />}
        </div>
        <LineMap
          line={trip.geometry as [number, number][]}
          basemaps={await getBasemaps()}
          className="h-80 sm:h-96 lg:sticky! lg:top-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-[calc(100dvh-8rem)]"
        />
        <div className="space-y-5">
          <div className="card space-y-6 p-5">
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
            {trip.warnings.includes('mock_elevation') && <PreviewMark />}
            {profile.elevationM && (
              <ElevationChart distM={profile.distM} elevationM={profile.elevationM} />
            )}
          </div>
          <Section id="difficulty" title="سختی">
            <DifficultyFactors
              factors={trip.difficulty.breakdown.map((f) => ({
                key: f.key,
                name: FACTOR_FA[f.key] ?? f.key,
                sub: f.sub,
              }))}
            />
          </Section>
          <p className="text-caption text-muted">
            زمان و سختی تخمینی است. وضع راه را پیش از حرکت بپرس. {planCreditsFa(trip).join('، ')}
          </p>
        </div>
      </div>
    </Page>
  );
}
