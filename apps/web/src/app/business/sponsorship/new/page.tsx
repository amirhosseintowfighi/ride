import { tehranDay } from '@ride/shared';
import { redirect } from 'next/navigation';
import { FormCard, Page, PreviewMark } from '@/components/ui';
import { DraftForm } from '../forms';
import { mySponsorship } from '../load';

export default async function NewCampaignPage({
  searchParams,
}: {
  searchParams: Promise<{ place?: string }>;
}) {
  const { place } = await searchParams;
  const { business, packages, payment } = await mySponsorship(
    `/business/sponsorship/new${place ? `?place=${encodeURIComponent(place)}` : ''}`,
  );
  if (payment === 'none' || !packages.length || !business.places.length)
    redirect('/business/sponsorship');
  return (
    <Page title="خرید نشان سپانسری" motif>
      <PreviewMark />
      <FormCard>
        <DraftForm
          places={business.places}
          placeId={business.places.find((p) => p.id === place)?.id}
          packages={packages}
          today={tehranDay(Date.now())}
        />
      </FormCard>
    </Page>
  );
}
