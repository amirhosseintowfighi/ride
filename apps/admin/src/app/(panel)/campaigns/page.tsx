import {
  CAMPAIGN_STATUS_FA,
  formatJalaliDate,
  formatNumberFa,
  jalaliDayNumeric,
  type AdminCampaign,
  type AdminSponsorship,
  type Me,
} from '@ride/shared';
import Link from 'next/link';
import { Decide } from '@/components/Decide';
import { Queue, queueParams, type QueueParams } from '@/components/Queue';
import { apiForRender, canWriteAds } from '@/lib/session';
import { countsFa } from '../ads/fields';
import { campaignAction, refundAction } from '../sponsorship/actions';

const { draft: _, ...STATUSES } = CAMPAIGN_STATUS_FA;
const STATES = { ...STATUSES, refund: 'بازپرداخت باز' };
const REFUND_FA = {
  due: 'پول در صف برگشت است.',
  sending: 'پول دارد برمی‌گردد.',
  done: 'پول برگشت داده شد.',
  check:
    'معلوم نیست پول برگشته یا نه. در پنل درگاه نگاه کن، اگر نرفته دستی برگردان، و شماره‌اش را اینجا بنویس.',
};
const toman = (n: number) => `${formatNumberFa(n)} تومان`;

export default async function CampaignsPage({ searchParams }: { searchParams: QueueParams }) {
  const { state, n } = await queueParams(searchParams, STATES, 'pending_review');
  const here = `/campaigns?state=${state}&page=${n}`;
  if (!canWriteAds(await apiForRender<Me>('/me', here)))
    return <p>فقط ویراستارها کمپین‌ها را می‌بینند.</p>;
  const [page, { revenue, openRefunds }] = await Promise.all([
    apiForRender<{ items: AdminCampaign[]; total: number; pageSize: number }>(
      `/admin/campaigns?${state === 'refund' ? 'openRefund=1' : `status=${state}`}&page=${n}`,
      here,
    ),
    apiForRender<AdminSponsorship>('/admin/sponsorship', here),
  ]);
  return (
    <>
      <p className="mb-6 text-sm" data-testid="revenue">
        درآمد همه‌ی کمپین‌ها: <span className="font-semibold">{toman(revenue.toman)}</span>
        {revenue.sampleToman > 0 && (
          <span className="text-zinc-500">
            {' '}
            · پرداخت آزمایشی (پول واقعی نیست): {toman(revenue.sampleToman)}
          </span>
        )}
      </p>
      {openRefunds > 0 && state !== 'refund' && (
        <p className="mb-6 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
          <Link href="/campaigns?state=refund" className="text-orange-800 hover:underline">
            {formatNumberFa(openRefunds)} بازپرداخت باز
          </Link>
        </p>
      )}
      <Queue title="کمپین‌های سپانسری" path="/campaigns" states={STATES} {...{ state, n, page }}>
        {page.items.map((c) => (
          <li
            key={`${c.id}-${c.status}`}
            data-testid="campaign"
            className="space-y-2 rounded-md border border-zinc-200 bg-white p-3 text-sm"
          >
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {c.placeId ? (
                <Link
                  href={`/places/${c.placeId}`}
                  className="font-semibold text-orange-800 hover:underline"
                >
                  {c.placeName}
                </Link>
              ) : (
                <span className="font-semibold">{c.placeName} (حذف‌شده)</span>
              )}
              <span>{c.business?.name ?? 'کسب‌وکار حذف شده'}</span>
              <Link
                href={`/audit?entityId=${c.id}`}
                className="ms-auto text-orange-800 hover:underline"
              >
                سابقه
              </Link>
            </p>
            {c.label && (
              <p>
                متن کنار نشان: <span className="font-semibold">{c.label}</span>
              </p>
            )}
            <p className="text-zinc-500">
              {c.packageName} · {formatNumberFa(c.days)} روز · از {jalaliDayNumeric(c.startsOn)} تا{' '}
              {jalaliDayNumeric(c.endsOn)}
            </p>
            <p>
              {c.fromCredit ? 'با روزهای مانده‌ی کمپین قبلی' : toman(c.priceToman ?? 0)}
              {c.fromCredit
                ? ''
                : c.paid
                  ? c.paid.sample
                    ? '، پرداخت آزمایشی (پول واقعی نیست)'
                    : `، پرداخت در ${formatJalaliDate(new Date(c.paid.at))}`
                  : '، پرداخت‌نشده'}
              {state !== 'pending_review' && state !== 'rejected' && ` · ${countsFa(c)}`}
            </p>
            {c.reason && <p>دلیل: {c.reason}</p>}
            {c.paid?.refund && <p>{REFUND_FA[c.paid.refund]}</p>}
            {(c.paid?.refund === 'check' || c.paid?.refund === 'due') && (
              <Decide
                action={refundAction.bind(null, c.id)}
                about={c.placeName}
                no={{ value: 'refunded', label: 'ثبت برگشت دستی' }}
                word="شماره‌ی پیگیری"
              />
            )}
            {c.pausedByOwner && <p>صاحبش متوقفش کرده و خودش می‌تواند ادامه بدهد.</p>}
            {c.creditDays > 0 && (
              <p>
                صاحبش زودتر پایانش داده و {formatNumberFa(c.creditDays)} روز طلب دارد
                {c.creditExpiresOn && `، تا ${formatJalaliDate(new Date(c.creditExpiresOn))}`}.
              </p>
            )}
            {c.status === 'pending_review' && (
              <Decide
                action={campaignAction.bind(null, c.id)}
                about={c.placeName}
                yes={{ value: 'approve', label: 'تأیید' }}
                no={{ value: 'reject', label: c.fromCredit ? 'رد' : 'رد و برگشت پول' }}
              />
            )}
            {c.status === 'active' && (
              <Decide
                action={campaignAction.bind(null, c.id)}
                about={c.placeName}
                no={{ value: 'pause', label: 'توقف' }}
              />
            )}
            {(c.status === 'active' || c.status === 'paused') && (
              <Decide
                action={campaignAction.bind(null, c.id)}
                about={c.placeName}
                yes={
                  c.status === 'paused' && !c.pausedByOwner
                    ? { value: 'resume', label: 'ادامه' }
                    : undefined
                }
                no={{ value: 'stop', label: 'پایان' }}
              />
            )}
          </li>
        ))}
      </Queue>
    </>
  );
}
