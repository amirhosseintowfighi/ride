import { formatNumberFa, type AdminReply, type Me } from '@ride/shared';
import Link from 'next/link';
import { Decide } from '@/components/Decide';
import { Queue, queueParams, type QueueParams } from '@/components/Queue';
import { apiForRender, canModerate } from '@/lib/session';
import { decideAction } from '../../businessActions';
import { MODERATION_FA } from '../../places/fields';

export default async function RepliesPage({ searchParams }: { searchParams: QueueParams }) {
  const { state, n } = await queueParams(searchParams, MODERATION_FA);
  const here = `/moderation/replies?state=${state}&page=${n}`;
  const [me, page] = await Promise.all([
    apiForRender<Me>('/me', here),
    apiForRender<{ items: AdminReply[]; total: number; pageSize: number }>(
      `/admin/review-replies?moderation=${state}&page=${n}`,
      here,
    ),
  ]);
  return (
    <Queue
      title="پاسخ صاحب مکان‌ها"
      path="/moderation/replies"
      states={MODERATION_FA}
      {...{ state, n, page }}
    >
      {page.items.map((r) => (
        <li
          key={`${r.id}-${r.version}`}
          data-testid="queue-item"
          className="space-y-2 rounded-md border border-zinc-200 bg-white p-3 text-sm"
        >
          <p>
            <Link href={`/places/${r.placeId}`} className="text-orange-800 hover:underline">
              {r.placeName}
            </Link>
            ، {r.businessName}
          </p>
          <p className="border-s-4 border-zinc-200 ps-3 whitespace-pre-wrap text-zinc-500">
            {formatNumberFa(r.review.stars)} از ۵: {r.review.text ?? 'بدون متن'}
          </p>
          <p className="whitespace-pre-wrap">{r.text}</p>
          {r.rejectReason && <p className="text-red-700">دلیل رد: {r.rejectReason}</p>}
          {canModerate(me) && (
            <Decide
              action={decideAction.bind(null, { kind: 'reply', id: r.id, version: r.version })}
              about={r.placeName}
              yes={r.moderation === 'approved' ? undefined : { value: 'approved', label: 'تأیید' }}
              no={r.moderation === 'rejected' ? undefined : { value: 'rejected', label: 'رد' }}
            />
          )}
        </li>
      ))}
    </Queue>
  );
}
