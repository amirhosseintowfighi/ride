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
import { apiForRender, canReviewBusiness } from '@/lib/session';
import { businessStatusAction } from '../businessActions';

export default async function BusinessesPage({ searchParams }: { searchParams: QueueParams }) {
  const { state, n } = await queueParams(searchParams, BUSINESS_STATUS_FA);
  const here = `/businesses?state=${state}&page=${n}`;
  if (!canReviewBusiness(await apiForRender<Me>('/me', here)))
    return <p>فقط ویراستارها کسب‌وکارها را می‌بینند.</p>;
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
        <li
          key={`${b.id}-${b.status}`}
          data-testid="business"
          className="space-y-2 rounded-md border border-zinc-200 bg-white p-3 text-sm"
        >
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-semibold">{b.name}</span>
            <bdi dir="ltr">{toPersianDigits(b.contactPhone)}</bdi>
            <span className="text-zinc-500">از {formatJalaliDate(new Date(b.createdAt))}</span>
            <Link
              href={`/audit?entityId=${b.id}`}
              className="ms-auto text-orange-800 hover:underline"
            >
              سابقه
            </Link>
          </p>
          <p className="text-zinc-500">
            {formatNumberFa(b.openClaims)} درخواست باز
            {b.places.map((p) => (
              <Link
                key={p.id}
                href={`/places/${p.id}`}
                className="ms-3 text-orange-800 hover:underline"
              >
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
