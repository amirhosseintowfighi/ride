import { BUSINESS_STATUS_FA, CLAIM_KIND_FA, formatJalaliDate } from '@ride/shared';
import Link from 'next/link';
import { button, FormCard, Note, Page, RowLink, Rows, Status } from '@/components/ui';
import { BusinessForm } from './forms';
import { BUSINESS_TONE, CLAIM_STATUS_FA, CLAIM_TONE } from './labels';
import { getMyBusiness, mayAsk } from './mine';

export default async function BusinessPage() {
  const b = await getMyBusiness('/business');
  if (!b)
    return (
      <Page title="ثبت کسب‌وکار" motif>
        <p>
          اگر تعمیرگاه، اقامتگاه، رستوران یا هر جای به‌دردبخوری برای موتورسوارها داری، اینجا مشخصاتش
          را خودت درست نگه می‌داری و به نظرها جواب می‌دهی. رایگان است.
        </p>
        <FormCard>
          <BusinessForm />
        </FormCard>
      </Page>
    );
  return (
    <Page title={b.name} motif>
      <Status tone={BUSINESS_TONE[b.status]} testId="business-status">
        {BUSINESS_STATUS_FA[b.status]}
      </Status>
      {b.status === 'pending' && (
        <Note>
          همکارهای ما بررسی‌اش می‌کنند و شاید تماس بگیرند. تا آن موقع می‌توانی مکان‌هایت را اضافه
          کنی.
        </Note>
      )}
      {b.statusReason && <Note>دلیل: {b.statusReason}</Note>}
      {b.status === 'rejected' && (
        <FormCard>
          <BusinessForm now={b} />
        </FormCard>
      )}

      {(b.places.length > 0 || b.status === 'approved') && (
        <section aria-labelledby="places" className="space-y-2">
          <h2 id="places" className="text-h2">
            مکان‌های من
          </h2>
          {b.places.length === 0 && <p>هنوز مکانی به نام تو نیست.</p>}
          <Rows>
            {b.places.map((p) => (
              <li key={p.id}>
                <RowLink
                  icon="store"
                  title={p.name}
                  href={b.status === 'approved' ? `/business/places/${p.id}` : `/places/${p.id}`}
                >
                  <span className="text-muted">{p.categoryFa}</span>
                </RowLink>
              </li>
            ))}
          </Rows>
        </section>
      )}
      {b.status === 'approved' && b.places.length > 0 && (
        <div className="card overflow-hidden">
          <RowLink href="/business/sponsorship" icon="star" title="نشان سپانسری و کمپین‌ها" />
        </div>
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
          <h2 id="claims" className="text-h2">
            درخواست‌ها
          </h2>
          <Rows>
            {b.claims.map((c) => (
              <li key={c.id} data-testid="claim">
                <RowLink href={`/business/claims/${c.id}`} icon="pin" title={c.placeName}>
                  <span className="mb-1 block text-muted">
                    {CLAIM_KIND_FA[c.kind]}، {formatJalaliDate(new Date(c.createdAt))}
                  </span>
                  <Status tone={CLAIM_TONE[c.status]}>{CLAIM_STATUS_FA[c.status]}</Status>
                </RowLink>
              </li>
            ))}
          </Rows>
        </section>
      )}
    </Page>
  );
}
