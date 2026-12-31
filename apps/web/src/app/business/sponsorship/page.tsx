import { CAMPAIGN_STATUS_FA, formatNumberFa } from '@ride/shared';
import Link from 'next/link';
import { button, Note, Page, PreviewMark, RowLink, SponsoredMark, Status } from '@/components/ui';
import { CAMPAIGN_TONE } from '../labels';
import { periodFa } from './labels';
import { mySponsorship } from './load';

export default async function SponsorshipPage() {
  const { business, campaigns, packages, payment } = await mySponsorship('/business/sponsorship');
  const closed = payment === 'none' || packages.length === 0;
  return (
    <Page title="نشان سپانسری" motif>
      <PreviewMark />
      <p>
        مکانت روی نقشه، در جست‌وجو و در صفحه‌ی خودش با این نشان و یک جمله‌ی کوتاه از تو دیده می‌شود:
      </p>
      <div className="card p-5">
        <SponsoredMark label="صبحانه از ۶ صبح" />
      </div>
      <p>
        جای مکان در فهرست، امتیاز، نظرها و «تأییدشده» با پول عوض نمی‌شود. اگر در یک فهرست سپانسرها
        زیاد باشند، نشان نوبتی دیده می‌شود.
      </p>
      {closed ? (
        <Note>فعلاً بسته‌ای برای خرید نیست.</Note>
      ) : business.places.length === 0 ? (
        <Note>اول باید مکانی به نام تو باشد.</Note>
      ) : (
        <Link href="/business/sponsorship/new" className={button.main}>
          خرید نشان
        </Link>
      )}
      <p>
        <Link href="/terms" className="link">
          شرایط خرید و برگشت پول
        </Link>
      </p>
      {campaigns.length > 0 && (
        <section aria-labelledby="campaigns" className="space-y-2">
          <h2 id="campaigns" className="text-h2">
            کمپین‌ها
          </h2>
          <ul className="space-y-3">
            {campaigns.map((c) => (
              <li key={c.id} data-testid="campaign" className="card overflow-hidden">
                <RowLink href={`/business/sponsorship/${c.id}`} icon="star" title={c.placeName}>
                  <span className="mb-1 block text-muted">
                    {periodFa(c)}
                    {c.creditDays > 0 && `، ${formatNumberFa(c.creditDays)} روز مانده`}
                  </span>
                  <Status tone={CAMPAIGN_TONE[c.status]}>{CAMPAIGN_STATUS_FA[c.status]}</Status>
                </RowLink>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Page>
  );
}
