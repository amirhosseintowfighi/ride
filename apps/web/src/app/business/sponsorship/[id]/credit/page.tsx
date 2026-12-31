import { formatJalaliDate, formatNumberFa, tehranDay } from '@ride/shared';
import { redirect } from 'next/navigation';
import { FormCard, Page } from '@/components/ui';
import { DraftForm } from '../../forms';
import { mySponsorship } from '../../load';

/** One more campaign from the days that were left of this one. */
export default async function CreditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const here = `/business/sponsorship/${encodeURIComponent(id)}`;
  const { business, campaigns } = await mySponsorship(`${here}/credit`);
  const from = campaigns.find((c) => c.id === id);
  if (!from?.creditDays || !business.places.length) redirect(here);
  return (
    <Page title={`نشان با ${formatNumberFa(from.creditDays)} روز مانده`} motif>
      <p>
        پرداختی ندارد. همه‌ی روزهای مانده یک‌جا استفاده می‌شود و کمپین تازه دوباره بررسی می‌شود.
        {from.creditExpiresOn &&
          ` تا ${formatJalaliDate(new Date(from.creditExpiresOn))} وقت داری که بفرستی‌اش.`}
      </p>
      <FormCard>
        <DraftForm
          places={business.places}
          placeId={from.placeId ?? undefined}
          creditOf={id}
          today={tehranDay(Date.now())}
        />
      </FormCard>
    </Page>
  );
}
