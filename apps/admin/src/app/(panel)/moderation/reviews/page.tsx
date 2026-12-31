import type { AdminReview, Me } from '@ride/shared';
import { Queue, queueParams, type QueueParams } from '@/components/Queue';
import { Note } from '@/components/ui';
import { apiForRender, canModerate } from '@/lib/session';
import { MODERATION_FA } from '../../places/fields';
import { ReviewCard } from './ReviewCard';

export default async function ReviewsPage({ searchParams }: { searchParams: QueueParams }) {
  const { state, n } = await queueParams(searchParams, MODERATION_FA);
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
    <Queue
      title="بررسی نظرها"
      path="/moderation/reviews"
      states={MODERATION_FA}
      unit="نظر"
      empty="صف خالی است."
      art="noReviews"
      columns={2}
      lead={!may && <Note>فقط ناظرها می‌توانند نظرها را تأیید یا رد کنند.</Note>}
      {...{ state, n, page }}
    >
      {page.items.map((r) => (
        <ReviewCard key={`${r.id}-${r.version}`} review={r} canModerate={may} />
      ))}
    </Queue>
  );
}
