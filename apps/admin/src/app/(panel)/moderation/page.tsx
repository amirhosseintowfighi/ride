import type { AdminPlacePhoto, Me } from '@ride/shared';
import { toPersianDigits } from '@ride/shared';
import { Empty, Note, PageHead, Tabs } from '@/components/ui';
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
    <main className="space-y-6">
      <PageHead title="بررسی عکس‌ها" />
      <Tabs
        label="وضعیت"
        items={STATES.map((s) => ({
          href: `/moderation?state=${s}`,
          label: MODERATION_FA[s],
          on: s === state,
        }))}
      >
        {toPersianDigits(String(page.total))} عکس
      </Tabs>
      {!canModerate(me) && state === 'pending' && (
        <Note>فقط ناظرها می‌توانند عکس‌ها را تأیید یا رد کنند.</Note>
      )}
      {page.items.length === 0 ? (
        <Empty>صف خالی است.</Empty>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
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
