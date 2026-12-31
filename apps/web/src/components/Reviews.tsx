import { formatJalaliDate, ratingFa, type ReviewKind } from '@ride/shared';
import { getReviews } from '@/lib/api';
import { Section, Stars } from './ui';

/** Approved reviews only. Writing one is for riders, in the app. */
export async function Reviews({ kind, id }: { kind: ReviewKind; id: string }) {
  const { rating, items } = await getReviews(kind, id);
  return (
    <Section id="reviews" title="نظر موتورسوارها">
      <p data-testid="rating">{ratingFa(rating)}</p>
      <ul className="divide-y divide-line empty:hidden">
        {items.map((r) => (
          <li key={r.id} className="space-y-1 py-4" data-testid="review">
            <p className="flex flex-wrap items-center gap-x-3">
              <Stars n={r.stars} />
              <bdi className="font-bold">{r.author ?? 'موتورسوار'}</bdi>
              <span className="text-caption text-muted">
                {formatJalaliDate(new Date(r.createdAt))}
              </span>
            </p>
            {r.text && <p className="whitespace-pre-line">{r.text}</p>}
            {r.photoUrl && (
              <img
                src={r.photoUrl}
                alt="عکس همراه نظر"
                loading="lazy"
                className="max-h-72 rounded-control"
              />
            )}
            {r.reply && (
              <div className="border-s-4 border-line ps-3" data-testid="reply">
                <p className="text-caption font-bold text-muted">پاسخ صاحب مکان</p>
                <p className="whitespace-pre-line">{r.reply.text}</p>
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="text-caption text-muted">امتیاز و نظر را از داخل برنامه‌ی رکاب می‌شود داد.</p>
    </Section>
  );
}
