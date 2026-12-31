import { errorCodeFa, type Payment } from '@ride/shared';
import { redirect } from 'next/navigation';
import { button, Note, Page, PreviewMark } from '@/components/ui';
import { session } from '@/lib/session';
import { SampleBank } from '../../sponsorship/forms';
import { toman } from '../../sponsorship/labels';

/** The page of the «bank» of PAYMENT_PROVIDER=mock, or a real payment we know nothing about yet. */
export default async function PaymentPage({ params }: { params: Promise<{ id: string }> }) {
  const id = encodeURIComponent((await params).id);
  const p = await session.apiForRender<Payment>(`/business/payments/${id}`, `/business/pay/${id}`);
  if (p.status !== 'pending') redirect(`/business/sponsorship/${p.campaignId}`);
  return (
    <Page title={p.mock ? 'درگاه پرداخت آزمایشی' : 'پرداخت هنوز معلوم نیست'}>
      {p.mock && <PreviewMark />}
      <Note>
        {p.mock
          ? 'این درگاه واقعی نیست. هیچ پولی جابه‌جا نمی‌شود و شماره‌ی کارت لازم نیست.'
          : errorCodeFa('payment_unclear')}
      </Note>
      <div className="card space-y-1 p-5">
        <p>
          {p.packageName} برای {p.placeName}
        </p>
        <p className="text-h1">{toman(p.amountToman)}</p>
      </div>
      {p.mock ? (
        <SampleBank paymentId={p.id} />
      ) : (
        // not a <Link>: it would be asked for before anybody taps it
        <a href={`/business/pay/${id}/back`} className={button.main}>
          دوباره بپرس
        </a>
      )}
    </Page>
  );
}
