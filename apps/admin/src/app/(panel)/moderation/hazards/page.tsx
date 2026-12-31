import type { AdminHazard, Me } from '@ride/shared';
import { Queue, queueParams, type QueueParams } from '@/components/Queue';
import { Note } from '@/components/ui';
import { apiForRender, canModerate } from '@/lib/session';
import { HazardCard } from './HazardCard';

const STATES = { waiting: 'بررسی‌نشده', live: 'روی نقشه', rejected: 'برداشته‌شده' } as const;

export default async function HazardsPage({ searchParams }: { searchParams: QueueParams }) {
  const { state, n } = await queueParams(searchParams, STATES, 'waiting');
  const here = `/moderation/hazards?state=${state}&page=${n}`;
  const [me, page] = await Promise.all([
    apiForRender<Me>('/me', here),
    apiForRender<{ items: AdminHazard[]; total: number; pageSize: number }>(
      `/admin/hazards?state=${state}&page=${n}`,
      here,
    ),
  ]);
  const may = canModerate(me);
  return (
    <Queue
      title="خطرهای جاده"
      path="/moderation/hazards"
      states={STATES}
      unit="خطر"
      empty="چیزی اینجا نیست."
      art="noHazards"
      columns={2}
      note="خطر همان لحظه روی نقشه می‌آید، چون ایمنی صبر نمی‌کند. صدا فقط بعد از تأیید پخش می‌شود."
      lead={!may && <Note>فقط ناظرها می‌توانند درباره‌ی خطرها تصمیم بگیرند.</Note>}
      {...{ state, n, page }}
    >
      {page.items.map((h) => (
        <HazardCard key={`${h.id}-${h.moderation}-${h.hasAudio}`} hazard={h} canModerate={may} />
      ))}
    </Queue>
  );
}
