import { BUSINESS_STATUS_FA, CLAIM_KIND_FA, formatJalaliDate } from '@ride/shared';
import Link from 'next/link';
import { button, Note, Page } from '@/components/ui';
import { BusinessForm } from './forms';
import { CLAIM_STATUS_FA } from './labels';
import { getMyBusiness, mayAsk } from './mine';

export default async function BusinessPage() {
  const b = await getMyBusiness('/business');
  if (!b)
    return (
      <Page title="ثبت کسب‌وکار">
        <p>
          اگر تعمیرگاه، اقامتگاه، رستوران یا هر جای به‌دردبخوری برای موتورسوارها داری، اینجا مشخصاتش
          را خودت درست نگه می‌داری و به نظرها جواب می‌دهی. رایگان است.
        </p>
        <BusinessForm />
      </Page>
    );
  return (
    <Page title={b.name}>
      <p className="text-lg text-dust" data-testid="business-status">
        {BUSINESS_STATUS_FA[b.status]}
      </p>
      {b.status === 'pending' && (
        <Note>
          همکارهای ما بررسی‌اش می‌کنند و شاید تماس بگیرند. تا آن موقع می‌توانی مکان‌هایت را اضافه
          کنی.
        </Note>
      )}
      {b.statusReason && <Note>دلیل: {b.statusReason}</Note>}
      {b.status === 'rejected' && <BusinessForm now={b} />}

      {(b.places.length > 0 || b.status === 'approved') && (
        <section aria-labelledby="places" className="space-y-2">
          <h2 id="places" className="text-xl font-bold">
            مکان‌های من
          </h2>
          {b.places.length === 0 && <p>هنوز مکانی به نام تو نیست.</p>}
          <ul className="divide-y divide-edge">
            {b.places.map((p) => (
              <li key={p.id}>
                <Link
                  href={b.status === 'approved' ? `/business/places/${p.id}` : `/places/${p.id}`}
                  className="block py-3 hover:bg-verge"
                >
                  <span className="block text-lg font-bold">{p.name}</span>
                  <span className="text-dust">{p.categoryFa}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {b.status === 'approved' && b.places.length > 0 && (
        <p>
          <Link href="/business/sponsorship" className="text-go underline">
            نشان سپانسری و کمپین‌ها
          </Link>
        </p>
      )}
      {mayAsk(b) && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Link href="/business/claim" className={button.main}>
            مکانم روی نقشه هست
          </Link>
          <Link href="/business/new" className={button.other}>
            اضافه کردن مکان تازه
          </Link>
        </div>
      )}
      {b.claims.length > 0 && (
        <section aria-labelledby="claims" className="space-y-2">
          <h2 id="claims" className="text-xl font-bold">
            درخواست‌ها
          </h2>
          <ul className="divide-y divide-edge">
            {b.claims.map((c) => (
              <li key={c.id} data-testid="claim">
                <Link href={`/business/claims/${c.id}`} className="block py-3 hover:bg-verge">
                  <span className="block text-lg font-bold">{c.placeName}</span>
                  <span className="text-dust">
                    {CLAIM_KIND_FA[c.kind]}، {formatJalaliDate(new Date(c.createdAt))}،{' '}
                    {CLAIM_STATUS_FA[c.status]}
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
