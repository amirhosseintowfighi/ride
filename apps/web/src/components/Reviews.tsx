import { formatJalaliDate, ratingFa, type ReviewKind } from '@ride/shared';
import { getReviews } from '@/lib/api';
import { Stars } from './ui';

/** Approved reviews only. Writing one is for riders, in the app. */
export async function Reviews({ kind, id }: { kind: ReviewKind; id: string }) {
  const { rating, items } = await getReviews(kind, id);
  return (
    <section aria-labelledby="reviews" className="space-y-4">
      <h2 id="reviews" className="text-xl font-bold">
        نظر موتورسوارها
      </h2>
      <p data-testid="rating">{ratingFa(rating)}</p>
      <ul className="divide-y divide-edge">
        {items.map((r) => (
          <li key={r.id} className="space-y-1 py-4" data-testid="review">
            <p className="flex flex-wrap items-center gap-x-3">
              <Stars n={r.stars} />
              <bdi className="font-bold">{r.author ?? 'موتورسوار'}</bdi>
              <span className="text-sm text-dust">{formatJalaliDate(new Date(r.createdAt))}</span>
            </p>
            {r.text && <p className="whitespace-pre-line">{r.text}</p>}
            {r.photoUrl && (
              <img
                src={r.photoUrl}
                alt="عکس همراه نظر"
                loading="lazy"
                className="max-h-72 rounded"
              />
            )}
            {r.reply && (
              <div className="border-s-4 border-edge ps-3" data-testid="reply">
                <p className="text-sm font-bold text-dust">پاسخ صاحب مکان</p>
                <p className="whitespace-pre-line">{r.reply.text}</p>
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="text-sm text-dust">امتیاز و نظر را از داخل برنامه‌ی رکاب می‌شود داد.</p>
    </section>
  );
}
