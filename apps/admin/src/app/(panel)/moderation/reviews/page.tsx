import type { AdminReview, Me } from '@ride/shared';
import { formatNumberFa } from '@ride/shared';
import Link from 'next/link';
import { apiForRender, canModerate } from '@/lib/session';
import { MODERATION_FA } from '../../places/fields';
import { ReviewCard } from './ReviewCard';

const STATES = ['pending', 'approved', 'rejected'] as const;

export default async function ReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const state = STATES.find((s) => s === sp.state) ?? 'pending';
  const n = Math.max(1, Number(sp.page) || 1);
  const here = `/moderation/reviews?state=${state}&page=${n}`;
  const [me, page] = await Promise.all([
    apiForRender<Me>('/me', here),
    apiForRender<{ items: AdminReview[]; total: number; pageSize: number }>(
      `/admin/reviews?moderation=${state}&page=${n}`,
      here,
    ),
  ]);
  const may = canModerate(me);
  return (
    <main>
      <h1 className="mb-4 text-2xl font-bold">بررسی نظرها</h1>
      <nav className="mb-6 flex gap-4 text-sm" aria-label="وضعیت">
        {STATES.map((s) => (
          <Link
            key={s}
            href={`/moderation/reviews?state=${s}`}
            aria-current={s === state ? 'page' : undefined}
            className={s === state ? 'font-bold' : 'text-orange-800 hover:underline'}
          >
            {MODERATION_FA[s]}
          </Link>
        ))}
        <span className="ms-auto text-zinc-500">{formatNumberFa(page.total)} نظر</span>
      </nav>
      {!may && (
        <p className="mb-4 text-sm text-zinc-500">
          فقط ناظرها می‌توانند نظرها را تأیید یا رد کنند.
        </p>
      )}
      {page.items.length === 0 ? (
        <p className="text-zinc-500">صف خالی است.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {page.items.map((r) => (
            <ReviewCard key={`${r.id}-${r.version}`} review={r} canModerate={may} />
          ))}
        </ul>
      )}
      <nav className="mt-4 flex gap-4 text-sm" aria-label="صفحه‌ها">
        {n > 1 && <Link href={`/moderation/reviews?state=${state}&page=${n - 1}`}>قبلی</Link>}
        {n * page.pageSize < page.total && (
          <Link href={`/moderation/reviews?state=${state}&page=${n + 1}`}>بعدی</Link>
        )}
      </nav>
    </main>
  );
}
