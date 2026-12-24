import type { AdminHazard, Me } from '@ride/shared';
import { formatNumberFa } from '@ride/shared';
import Link from 'next/link';
import { Pager } from '@/components/Pager';
import { apiForRender, canModerate } from '@/lib/session';
import { HazardCard } from './HazardCard';

const STATES = { waiting: 'بررسی‌نشده', live: 'روی نقشه', rejected: 'برداشته‌شده' } as const;
type State = keyof typeof STATES;

export default async function HazardsPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const state: State = sp.state && sp.state in STATES ? (sp.state as State) : 'waiting';
  const n = Math.max(1, Number(sp.page) || 1);
  const base = `/moderation/hazards?state=${state}`;
  const here = `${base}&page=${n}`;
  const [me, list] = await Promise.all([
    apiForRender<Me>('/me', here),
    apiForRender<{ items: AdminHazard[]; total: number; pageSize: number }>(
      `/admin/hazards?state=${state}&page=${n}`,
      here,
    ),
  ]);
  const may = canModerate(me);
  return (
    <main>
      <h1 className="mb-1 text-2xl font-bold">خطرهای جاده</h1>
      <p className="mb-4 text-sm text-zinc-500">
        خطر همان لحظه روی نقشه می‌آید، چون ایمنی صبر نمی‌کند. صدا فقط بعد از تأیید پخش می‌شود.
      </p>
      <nav className="mb-6 flex gap-4 text-sm" aria-label="وضعیت">
        {(Object.keys(STATES) as State[]).map((s) => (
          <Link
            key={s}
            href={`/moderation/hazards?state=${s}`}
            aria-current={s === state ? 'page' : undefined}
            className={s === state ? 'font-bold' : 'text-orange-800 hover:underline'}
          >
            {STATES[s]}
          </Link>
        ))}
        <span className="ms-auto text-zinc-500">{formatNumberFa(list.total)} خطر</span>
      </nav>
      {!may && (
        <p className="mb-4 text-sm text-zinc-500">
          فقط ناظرها می‌توانند درباره‌ی خطرها تصمیم بگیرند.
        </p>
      )}
      {list.items.length === 0 ? (
        <p className="text-zinc-500">چیزی اینجا نیست.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {list.items.map((h) => (
            <HazardCard
              key={`${h.id}-${h.moderation}-${h.hasAudio}`}
              hazard={h}
              canModerate={may}
            />
          ))}
        </ul>
      )}
      <Pager href={base} page={n} pageSize={list.pageSize} total={list.total} />
    </main>
  );
}
