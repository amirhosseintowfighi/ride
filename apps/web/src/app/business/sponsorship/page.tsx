import { CAMPAIGN_STATUS_FA, formatNumberFa } from '@ride/shared';
import Link from 'next/link';
import { button, Note, Page, SponsoredMark } from '@/components/ui';
import { periodFa } from './labels';
import { mySponsorship } from './load';

export default async function SponsorshipPage() {
  const { business, campaigns, packages, payment } = await mySponsorship('/business/sponsorship');
  const closed = payment === 'none' || packages.length === 0;
  return (
    <Page title="نشان سپانسری">
      <p>
        مکانت روی نقشه، در جست‌وجو و در صفحه‌ی خودش با این نشان و یک جمله‌ی کوتاه از تو دیده می‌شود:
      </p>
      <SponsoredMark label="صبحانه از ۶ صبح" />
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
        <Link href="/terms" className="text-go underline">
          شرایط خرید و برگشت پول
        </Link>
      </p>
      {campaigns.length > 0 && (
        <section aria-labelledby="campaigns" className="space-y-2">
          <h2 id="campaigns" className="text-xl font-bold">
            کمپین‌ها
          </h2>
          <ul className="divide-y divide-edge">
            {campaigns.map((c) => (
              <li key={c.id} data-testid="campaign">
                <Link href={`/business/sponsorship/${c.id}`} className="block py-3 hover:bg-verge">
                  <span className="block text-lg font-bold">{c.placeName}</span>
                  <span className="block text-dust">
                    {CAMPAIGN_STATUS_FA[c.status]}، {periodFa(c)}
                    {c.creditDays > 0 && `، ${formatNumberFa(c.creditDays)} روز مانده`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Page>
  );
}
