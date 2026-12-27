import {
  CAMPAIGN_STATUS_FA,
  formatJalaliDate,
  formatNumberFa,
  STAT_FA,
  tehranDay,
  type Campaign,
} from '@ride/shared';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Facts, Note, Page, SponsoredMark } from '@/components/ui';
import { DraftButtons } from '../forms';
import { periodFa, toman } from '../labels';
import { mySponsorship } from '../load';

function next(c: Campaign): string | null {
  switch (c.status) {
    case 'draft':
      return 'بعد از پرداخت بررسی می‌شود. اگر بررسی طول بکشد، روزهایش کم نمی‌شود.';
    case 'pending_review':
      return 'پرداخت شد. همکارهای ما بررسی‌اش می‌کنند و بعد نشان دیده می‌شود.';
    case 'active':
      return c.startsOn > tehranDay(Date.now())
        ? `تأیید شد و ${formatJalaliDate(new Date(c.startsOn))} شروع می‌شود.`
        : 'نشان حالا دیده می‌شود.';
    case 'paused':
      return 'فعلاً نشان داده نمی‌شود. روزهای توقف بعداً اضافه می‌شود.';
    default:
      return null;
  }
}

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { campaigns, payment } = await mySponsorship(
    `/business/sponsorship/${encodeURIComponent(id)}`,
  );
  const c = campaigns.find((x) => x.id === id);
  if (!c) notFound();
  const ran = c.status === 'active' || c.status === 'paused' || c.status === 'ended';
  const what = next(c);
  return (
    <Page title={c.placeName}>
      <p className="text-lg text-dust" data-testid="campaign-status">
        {CAMPAIGN_STATUS_FA[c.status]}
      </p>
      {what && <p>{what}</p>}
      {c.reason && <Note>دلیل: {c.reason}</Note>}
      <SponsoredMark label={c.label} />
      <Facts
        items={[
          ['بسته', c.packageName ?? '—'],
          ['مدت', `${formatNumberFa(c.days)} روز`],
          ['قیمت', c.priceToman === null ? '—' : toman(c.priceToman)],
        ]}
      />
      <p>{periodFa(c)}</p>
      {c.paid && (
        <p>
          {c.paid.sample
            ? 'پرداخت آزمایشی بود و پولی جابه‌جا نشده.'
            : `پرداخت در ${formatJalaliDate(new Date(c.paid.at))}`}
        </p>
      )}
      {c.status === 'draft' && <DraftButtons id={c.id} mayPay={payment !== 'none'} />}
      {ran && (
        <section aria-labelledby="stats" className="space-y-3" data-testid="campaign-stats">
          <h2 id="stats" className="text-xl font-bold">
            در این مدت
          </h2>
          <Facts
            items={(['views', 'opens', 'calls', 'directions'] as const).map(
              (k) => [STAT_FA[k], formatNumberFa(c[k])] as const,
            )}
          />
          <p>
            <Link href={`/business/places/${c.placeId}`} className="text-go underline">
              آمار روزانه‌ی مکان
            </Link>
          </p>
        </section>
      )}
    </Page>
  );
}
