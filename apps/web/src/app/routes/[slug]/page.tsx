import {
  FACTOR_FA,
  formatDecimalFa,
  formatNumberFa,
  kmFa,
  ROUTE_TAGS_FA,
  SEASONS_FA,
} from '@ride/shared';
import { Icon } from '@ride/ui/web';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AdSlot } from '@/components/AdSlot';
import LineMap from '@/components/LineMap';
import { Photos } from '@/components/Photos';
import { Reviews } from '@/components/Reviews';
import {
  ActionBar,
  button,
  DifficultyFactors,
  difficultyOf,
  Facts,
  JsonLd,
  Note,
  outOfTen,
  Page,
  ratingLd,
  Section,
} from '@/components/ui';
import { getBasemaps, getRoute } from '@/lib/api';
import { SITE_URL } from '@/lib/config';

type Props = { params: Promise<{ slug: string }> };
export const revalidate = 300;
// none are built ahead (the build has no API); each is made on its first visit and then kept
export const generateStaticParams = () => [];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await getRoute((await params).slug);
  if (!r) return {};
  const url = `/routes/${r.slug}`;
  const description =
    r.summary ??
    `مسیر موتورسواری${r.distanceM === null ? '' : `، ${kmFa(r.distanceM)}`}، سختی ${outOfTen(difficultyOf(r))}.`;
  return {
    title: r.title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: r.title,
      description,
      url,
      type: 'article',
      images: [{ url: `/og${url}`, width: 1200, height: 630, alt: r.title }],
    },
    twitter: { card: 'summary_large_image' },
  };
}

export default async function RoutePage({ params }: Props) {
  const r = await getRoute((await params).slug);
  if (!r) notFound();
  const basemaps = await getBasemaps();
  const about = [
    r.tags.map((x) => ROUTE_TAGS_FA[x]).join('، '),
    r.seasons.length ? `بهترین فصل: ${r.seasons.map((x) => SEASONS_FA[x]).join('، ')}` : '',
  ].filter(Boolean);
  return (
    <Page title={r.title}>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'TouristTrip',
          name: r.title,
          ...(r.summary && { description: r.summary }),
          url: `${SITE_URL}/routes/${r.slug}`,
          ...ratingLd(r.rating),
        }}
      />
      {r.summary && <p className="text-base leading-7">{r.summary}</p>}
      {about.map((x) => (
        <p key={x} className="text-muted">
          {x}
        </p>
      ))}
      {r.source === 'seed' && (
        <Note>
          این مسیر نمونه از روی جاده‌های OpenStreetMap ساخته شده و تیم رکاب هنوز آن را نرفته است.
          وضع جاده را پیش از رفتن بپرس.
        </Note>
      )}
      <Photos photos={r.photos} name={r.title} />
      {r.line.length > 1 && <LineMap line={r.line} basemaps={basemaps} />}
      <div className="card p-5">
        <Facts
          items={[
            ['مسافت', r.distanceM === null ? '—' : kmFa(r.distanceM)],
            [
              r.difficultyOverride === null ? 'سختی (خودکار)' : 'سختی (تیم رکاب)',
              outOfTen(difficultyOf(r)),
            ],
          ]}
        />
      </div>
      {r.line.length > 1 && (
        <ActionBar>
          <Link href={`/plan?route=${r.slug}`} className={button.main}>
            <Icon name="route" size={22} />
            برنامه‌ریزی این مسیر
          </Link>
        </ActionBar>
      )}
      <Section id="difficulty" title="سختی از کجا می‌آید">
        <p className="text-muted" data-testid="difficulty-note">
          {r.difficultyOverride === null
            ? 'سختی خودکار از شکل و ارتفاع جاده حساب شده. فصل و هوا در آن نیست.'
            : `سختی را تیم رکاب تعیین کرده.${
                r.difficultyAuto === null
                  ? ''
                  : ` محاسبه‌ی خودکار: ${formatDecimalFa(r.difficultyAuto)}`
              }`}
        </p>
        <DifficultyFactors
          factors={r.difficultyBreakdown
            .filter((f) => f.key !== 'season')
            .map((f) => ({ key: f.key, name: FACTOR_FA[f.key] ?? f.key, sub: f.sub }))}
        />
        <p>
          {r.elevGainM === null || r.maxAltitudeM === null
            ? 'ارتفاع این مسیر را نمی‌دانیم.'
            : `${formatNumberFa(r.elevGainM)} متر سربالایی، بلندترین نقطه ${formatNumberFa(r.maxAltitudeM)} متر`}
        </p>
      </Section>
      <Reviews kind="routes" id={r.id} />
      <AdSlot slot="route_detail" />
    </Page>
  );
}
