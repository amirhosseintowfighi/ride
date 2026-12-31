import { FUEL_FA, openingHoursFa, toPersianDigits, type Place } from '@ride/shared';
import { Icon } from '@ride/ui/web';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { AdSlot } from '@/components/AdSlot';
import { CountedLink, CountOpened } from '@/components/CountPlace';
import { CountSponsored } from '@/components/CountSponsored';
import { Photos } from '@/components/Photos';
import { Reviews } from '@/components/Reviews';
import {
  ActionBar,
  button,
  JsonLd,
  Page,
  PreviewMark,
  ratingLd,
  SponsoredMark,
} from '@/components/ui';
import { getCategories, getPlace } from '@/lib/api';
import { SITE_URL } from '@/lib/config';

type Props = { params: Promise<{ id: string }> };
export const revalidate = 300;
export const generateStaticParams = () => [];

const categoryOf = async (p: Place) =>
  (await getCategories()).find((c) => c.key === p.categoryKey)?.nameFa ?? 'مکان';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getPlace((await params).id);
  if (!p) return {};
  const url = `/places/${p.id}`;
  const description = [await categoryOf(p), p.address].filter(Boolean).join('، ');
  return {
    title: p.name,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: p.name,
      description,
      url,
      images: [{ url: `/og${url}`, width: 1200, height: 630, alt: p.name }],
    },
    twitter: { card: 'summary_large_image' },
  };
}

export default async function PlacePage({ params }: Props) {
  const p = await getPlace((await params).id);
  if (!p) notFound();
  const category = await categoryOf(p);
  const hours = p.openingHours && openingHoursFa(p.openingHours);
  const counted = p.managed ? p.id : null;
  return (
    <Page title={p.name}>
      {counted && !p.sponsored && <CountOpened id={counted} />}
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'Place',
          name: p.name,
          url: `${SITE_URL}/places/${p.id}`,
          geo: { '@type': 'GeoCoordinates', latitude: p.lat, longitude: p.lon },
          ...(p.address && { address: p.address }),
          ...(p.phone && { telephone: p.phone }),
          ...ratingLd(p.rating),
        }}
      />
      <p className="text-muted">
        {category}، {p.verified ? 'تأییدشده' : 'تأییدنشده'}
      </p>
      {p.sponsored && (
        <>
          <SponsoredMark label={p.sponsored.label} />
          <PreviewMark />
          <CountSponsored event="click" ids={[p.id]} />
        </>
      )}
      <Photos photos={p.photos} name={p.name} />
      <dl className="card divide-y divide-line px-5 py-2">
        <Detail label="نشانی">{p.address}</Detail>
        <Detail label="تلفن">
          {p.phone && (
            <CountedLink
              id={counted}
              event="call"
              href={`tel:${p.phone.replace(/[ -]/g, '')}`}
              className="link"
            >
              <bdi dir="ltr">{toPersianDigits(p.phone)}</bdi>
            </CountedLink>
          )}
        </Detail>
        <Detail label="ساعت کار">
          {hours ? (
            hours.map((h) => <p key={h}>{h}</p>)
          ) : p.openingHours ? (
            <bdi dir="ltr">{p.openingHours}</bdi>
          ) : null}
        </Detail>
        {p.categoryKey === 'fuel' && (
          <Detail label="سوخت">{p.fuelTypes.map((f) => FUEL_FA[f] ?? f).join('، ') || null}</Detail>
        )}
      </dl>
      <ActionBar>
        <Link href={`/map?at=${p.lat},${p.lon},15&place=${p.id}`} className={button.main}>
          <Icon name="pin" size={22} className="shrink-0" />
          دیدن روی نقشه
        </Link>
        <CountedLink
          id={counted}
          event="direction"
          href={`geo:${p.lat},${p.lon}?q=${p.lat},${p.lon}`}
          className={`${button.other} sm:hidden`}
        >
          باز کردن در مسیریاب گوشی
        </CountedLink>
      </ActionBar>
      {p.source === 'osm' && (
        <p className="text-caption text-muted">
          این مشخصات از OpenStreetMap آمده و ممکن است قدیمی باشد.
        </p>
      )}
      <p className="text-caption text-muted">
        صاحب این مکانی؟{' '}
        <a href={`/business/claim?place=${p.id}`} rel="nofollow" className="link">
          مدیریتش را بگیر
        </a>
      </p>
      <Reviews kind="places" id={p.id} />
      <AdSlot slot="place_detail" />
    </Page>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6rem_1fr] gap-4 py-3">
      <dt className="text-muted">{label}</dt>
      <dd>{children ?? <span className="text-muted">نمی‌دانیم</span>}</dd>
    </div>
  );
}
