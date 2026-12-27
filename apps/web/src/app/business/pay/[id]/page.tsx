import type { Payment } from '@ride/shared';
import { redirect } from 'next/navigation';
import { Note, Page } from '@/components/ui';
import { session } from '@/lib/session';
import { SampleBank } from '../../sponsorship/forms';
import { toman } from '../../sponsorship/labels';

/** Stands in for the page of a bank (PAYMENT_PROVIDER=mock, refused in production). */
export default async function SampleBankPage({ params }: { params: Promise<{ id: string }> }) {
  const id = encodeURIComponent((await params).id);
  const p = await session.apiForRender<Payment>(`/business/payments/${id}`, `/business/pay/${id}`);
  if (!p.sample || p.status !== 'pending') redirect(`/business/sponsorship/${p.campaignId}`);
  return (
    <Page title="درگاه پرداخت آزمایشی">
      <Note>این درگاه واقعی نیست. هیچ پولی جابه‌جا نمی‌شود و شماره‌ی کارت لازم نیست.</Note>
      <p>
        {p.packageName} برای {p.placeName}
      </p>
      <p className="text-3xl font-extrabold">{toman(p.amountToman)}</p>
      <SampleBank paymentId={p.id} />
    </Page>
  );
}
