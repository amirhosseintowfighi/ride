import {
  BUSINESS_STATUS_FA,
  formatJalaliDate,
  formatNumberFa,
  toPersianDigits,
  type AdminBusiness,
  type Me,
} from '@ride/shared';
import Link from 'next/link';
import { Decide } from '@/components/Decide';
import { Queue, queueParams, type QueueParams } from '@/components/Queue';
import { Note } from '@/components/ui';
import { apiForRender, canReviewBusiness } from '@/lib/session';
import { businessStatusAction } from '../businessActions';

export default async function BusinessesPage({ searchParams }: { searchParams: QueueParams }) {
  const { state, n } = await queueParams(searchParams, BUSINESS_STATUS_FA);
  const here = `/businesses?state=${state}&page=${n}`;
  if (!canReviewBusiness(await apiForRender<Me>('/me', here)))
    return <Note>فقط ویراستارها کسب‌وکارها را می‌بینند.</Note>;
  const page = await apiForRender<{ items: AdminBusiness[]; total: number; pageSize: number }>(
    `/admin/businesses?status=${state}&page=${n}`,
    here,
  );
  return (
    <Queue
      title="کسب‌وکارها"
      path="/businesses"
      states={BUSINESS_STATUS_FA}
      {...{ state, n, page }}
    >
      {page.items.map((b) => (
        <li key={`${b.id}-${b.status}`} data-testid="business" className="card space-y-3 p-4">
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-bold">{b.name}</span>
            <bdi dir="ltr">{toPersianDigits(b.contactPhone)}</bdi>
            <span className="text-muted">از {formatJalaliDate(new Date(b.createdAt))}</span>
            <Link href={`/audit?entityId=${b.id}`} className="link ms-auto">
              سابقه
            </Link>
          </p>
          <p className="text-muted">
            {formatNumberFa(b.openClaims)} درخواست باز
            {b.places.map((p) => (
              <Link key={p.id} href={`/places/${p.id}`} className="link ms-3">
                {p.name}
              </Link>
            ))}
          </p>
          {b.statusReason && <p>دلیل: {b.statusReason}</p>}
          <Decide
            action={businessStatusAction.bind(null, b.id)}
            about={b.name}
            yes={
              b.status === 'approved'
                ? undefined
                : { value: 'approved', label: b.status === 'suspended' ? 'رفع تعلیق' : 'تأیید' }
            }
            no={
              b.status === 'pending'
                ? { value: 'rejected', label: 'رد' }
                : b.status === 'approved'
                  ? { value: 'suspended', label: 'تعلیق' }
                  : undefined
            }
          />
        </li>
      ))}
    </Queue>
  );
}
