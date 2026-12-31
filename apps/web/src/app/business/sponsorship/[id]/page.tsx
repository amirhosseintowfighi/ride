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
import {
  button,
  Facts,
  Note,
  Page,
  PreviewMark,
  Section,
  SponsoredMark,
  Status,
} from '@/components/ui';
import { CAMPAIGN_TONE } from '../../labels';
import { DraftButtons, OwnerButtons } from '../forms';
import { periodFa, toman } from '../labels';
import { mySponsorship } from '../load';

function next(c: Campaign): string | null {
  switch (c.status) {
    case 'draft':
      return 'بعد از پرداخت بررسی می‌شود. اگر بررسی طول بکشد، روزهایش کم نمی‌شود.';
    case 'pending_review':
      return `${c.fromCredit ? 'فرستاده شد.' : 'پرداخت شد.'} همکارهای ما بررسی‌اش می‌کنند و بعد نشان دیده می‌شود.`;
    case 'active':
      return c.startsOn > tehranDay(Date.now())
        ? `تأیید شد و ${formatJalaliDate(new Date(c.startsOn))} شروع می‌شود.`
        : 'نشان حالا دیده می‌شود.';
    case 'paused':
      return c.pausedByOwner
        ? 'خودت متوقفش کرده‌ای. هر وقت ادامه بدهی، روزهای مانده از همان روز حساب می‌شود.'
        : 'فعلاً نشان داده نمی‌شود. روزهای توقف بعداً اضافه می‌شود.';
    default:
      return null;
  }
}

function refundFa({ sample, refund }: NonNullable<Campaign['paid']>): string {
  if (sample) return refund ? 'اگر پول واقعی بود، همه‌اش برمی‌گشت.' : '';
  if (refund === 'done') return 'همه‌ی پول را برگرداندیم. رسیدنش به کارت با بانک است.';
  return refund ? 'همه‌ی پول برمی‌گردد. تا انجام شود، همین‌جا می‌بینی.' : '';
}

export default async function CampaignPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ unpaid?: string }>;
}) {
  const { id } = await params;
  const { unpaid } = await searchParams;
  const { campaigns, payment } = await mySponsorship(
    `/business/sponsorship/${encodeURIComponent(id)}`,
  );
  const c = campaigns.find((x) => x.id === id);
  if (!c) notFound();
  const ran = c.status === 'active' || c.status === 'paused' || c.status === 'ended';
  const what = next(c);
  const started = c.startsOn <= tehranDay(Date.now());
  const running = c.status === 'active' || (c.status === 'paused' && c.pausedByOwner);
  const lastDay = c.creditExpiresOn && formatJalaliDate(new Date(c.creditExpiresOn));
  // a campaign paid with such days keeps their date
  const kept =
    lastDay && c.creditExpiresOn! < tehranDay(Date.now())
      ? `از بین می‌رود، چون مهلتش ${lastDay} تمام شد.`
      : `${lastDay ? `تا ${lastDay}` : 'تا دوازده ماه'} برای یک کمپین دیگر می‌ماند.`;
  return (
    <Page title={c.placeName} motif>
      <PreviewMark />
      <Status tone={CAMPAIGN_TONE[c.status]} testId="campaign-status">
        {CAMPAIGN_STATUS_FA[c.status]}
      </Status>
      {unpaid && c.status === 'draft' && (
        <Note>پرداخت انجام نشد. اگر پولی کم شده، بانک برش می‌گرداند.</Note>
      )}
      {what && <p>{what}</p>}
      {c.reason && <Note>دلیل: {c.reason}</Note>}
      <div className="card space-y-5 p-5">
        <SponsoredMark label={c.label} />
        <Facts
          items={[
            ['بسته', c.packageName ?? '—'],
            ['مدت', `${formatNumberFa(c.days)} روز`],
            [
              'قیمت',
              c.fromCredit ? 'از روزهای مانده' : c.priceToman === null ? '—' : toman(c.priceToman),
            ],
          ]}
        />
        <p>{periodFa(c)}</p>
      </div>
      {c.paid && (
        <p>
          {c.paid.sample
            ? 'پرداخت آزمایشی بود و پولی جابه‌جا نشده.'
            : `پرداخت در ${formatJalaliDate(new Date(c.paid.at))}.`}{' '}
          {refundFa(c.paid)}
        </p>
      )}
      {c.creditExpired && lastDay && (
        <p data-testid="credit-expired">
          روزهای مانده‌ی این کمپین را تا {lastDay} می‌شد استفاده کرد. این مهلت تمام شده است.
        </p>
      )}
      {c.creditDays > 0 && (
        <section className="card space-y-3 p-5" data-testid="credit">
          <p>
            {formatNumberFa(c.creditDays)} روز از این کمپین مانده و می‌توانی با آن یک کمپین دیگر
            بسازی. {lastDay && `تا ${lastDay} وقت داری.`}
          </p>
          <Link href={`/business/sponsorship/${c.id}/credit`} className={button.main}>
            استفاده از روزهای مانده
          </Link>
        </section>
      )}
      {c.status === 'draft' && <DraftButtons id={c.id} mayPay={payment !== 'none'} />}
      {c.priceToman !== null && (running || c.status === 'pending_review') && (
        <OwnerButtons
          id={c.id}
          mayPause={c.status === 'active'}
          mayResume={c.status === 'paused'}
          daysKept={started && running ? `روزهای بعد از امروز ${kept}` : `همه‌ی روزها ${kept}`}
        />
      )}
      {ran && (
        <Section id="stats" title="در این مدت" testId="campaign-stats">
          <Facts
            items={(['views', 'opens', 'calls', 'directions'] as const).map(
              (k) => [STAT_FA[k], formatNumberFa(c[k])] as const,
            )}
          />
          <p>
            <Link href={`/business/places/${c.placeId}`} className="link">
              آمار روزانه‌ی مکان
            </Link>
          </p>
        </Section>
      )}
    </Page>
  );
}
