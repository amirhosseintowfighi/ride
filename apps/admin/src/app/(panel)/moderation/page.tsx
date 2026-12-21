import type { AdminPlacePhoto, Me } from '@ride/shared';
import { toPersianDigits } from '@ride/shared';
import Link from 'next/link';
import { apiForRender, canModerate } from '@/lib/session';
import { MODERATION_FA } from '../places/fields';
import { ModerationCard } from './ModerationCard';

type Item = AdminPlacePhoto & { placeId: string; placeName: string };
const STATES = ['pending', 'approved', 'rejected'] as const;

export default async function ModerationPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>;
}) {
  const sp = await searchParams;
  const state = STATES.find((s) => s === sp.state) ?? 'pending';
  const here = `/moderation?state=${state}`;
  const [me, page] = await Promise.all([
    apiForRender<Me>('/me', here),
    apiForRender<{ items: Item[]; total: number }>(`/admin/photos?moderation=${state}`, here),
  ]);
  return (
    <main>
      <h1 className="mb-4 text-2xl font-bold">بررسی عکس‌ها</h1>
      <nav className="mb-6 flex gap-4 text-sm" aria-label="وضعیت">
        {STATES.map((s) => (
          <Link
            key={s}
            href={`/moderation?state=${s}`}
            aria-current={s === state ? 'page' : undefined}
            className={s === state ? 'font-bold' : 'text-orange-800 hover:underline'}
          >
            {MODERATION_FA[s]}
          </Link>
        ))}
        <span className="ms-auto text-zinc-500">{toPersianDigits(String(page.total))} عکس</span>
      </nav>
      {!canModerate(me) && state === 'pending' && (
        <p className="mb-4 text-sm text-zinc-500">
          فقط ناظرها می‌توانند عکس‌ها را تأیید یا رد کنند.
        </p>
      )}
      {page.items.length === 0 ? (
        <p className="text-zinc-500">صف خالی است.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {page.items.map((i) => (
            <ModerationCard
              key={i.id}
              item={i}
              canModerate={canModerate(me) && state === 'pending'}
            />
          ))}
        </ul>
      )}
    </main>
  );
}
