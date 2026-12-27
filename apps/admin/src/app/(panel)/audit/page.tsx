import type { AuditEntry, Me } from '@ride/shared';
import { formatJalaliDate, formatNumberFa, formatTehranTime } from '@ride/shared';
import Link from 'next/link';
import { Pager } from '@/components/Pager';
import { apiForRender, isSuperadmin } from '@/lib/session';

const AREAS: Record<string, string> = {
  user: 'کاربر',
  account: 'حساب به خواست خود کاربر',
  hazard: 'خطر',
  review: 'نظر',
  place: 'مکان',
  placePhoto: 'عکس مکان',
  placeCategory: 'دسته‌ی مکان',
  route: 'مسیر',
  routePhoto: 'عکس مسیر',
  motorcycleModel: 'موتورسیکلت',
  ad: 'تبلیغ',
  adSlot: 'جای تبلیغ',
  sponsorship: 'سپانسری',
  sponsorshipCaps: 'سقف سپانسری',
  limits: 'سقف‌ها',
  package: 'بسته‌ی سپانسری',
  campaign: 'کمپین',
  business: 'کسب‌وکار',
  claim: 'درخواست مکان',
  reply: 'پاسخ صاحب مکان',
};
const VERBS: Record<string, string> = {
  create: 'ساخت',
  update: 'تغییر',
  delete: 'حذف',
  set: 'تنظیم',
  remove: 'حذف',
  status: 'تغییر وضعیت',
  setRole: 'تغییر نقش',
  moderate: 'بررسی',
  decide: 'بررسی',
  upload: 'افزودن',
  refund: 'برگشت پول',
};
function actionFa(action: string) {
  const [area = '', verb = ''] = action.split('.');
  return `${VERBS[verb] ?? verb} ${AREAS[area] ?? area}`;
}

/** only what changed; the whole record is a wall of text */
function changes(before: unknown, after: unknown): [string, string, string][] {
  const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
  const [a, b] = [obj(before), obj(after)];
  const show = (v: unknown) =>
    v === undefined || v === null ? '—' : typeof v === 'string' ? v : JSON.stringify(v);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((k) => k !== 'updatedAt' && JSON.stringify(a[k]) !== JSON.stringify(b[k]))
    .map((k) => [k, show(a[k]), show(b[k])]);
}

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ entityId?: string; actorId?: string; area?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const n = Math.max(1, Number(sp.page) || 1);
  const q = new URLSearchParams();
  for (const k of ['entityId', 'actorId'] as const) if (sp[k]) q.set(k, sp[k]);
  if (sp.area && sp.area in AREAS) q.set('area', sp.area);
  const here = `/audit?${q}&page=${n}`;
  if (!isSuperadmin(await apiForRender<Me>('/me', here)))
    return <p>فقط مدیر کل سابقه‌ی کارها را می‌بیند.</p>;
  const list = await apiForRender<{ items: AuditEntry[]; total: number; pageSize: number }>(
    `/admin/audit?${q}&page=${n}`,
    here,
  );
  const area = q.get('area');
  return (
    <main>
      <h1 className="mb-4 text-2xl font-bold">سابقه‌ی کارها</h1>
      <nav className="mb-6 flex flex-wrap gap-4 text-sm" aria-label="بخش">
        <Link href="/audit" className={q.size ? 'text-orange-800 hover:underline' : 'font-bold'}>
          همه
        </Link>
        {Object.entries(AREAS).map(([k, fa]) => (
          <Link
            key={k}
            href={`/audit?area=${k}`}
            className={k === area ? 'font-bold' : 'text-orange-800 hover:underline'}
          >
            {fa}
          </Link>
        ))}
        <span className="ms-auto text-zinc-500">{formatNumberFa(list.total)} کار</span>
      </nav>
      {list.items.length === 0 ? (
        <p className="text-zinc-500">کاری ثبت نشده.</p>
      ) : (
        <ul className="space-y-3">
          {list.items.map((e) => (
            <li
              key={e.id}
              className="rounded-md border border-zinc-200 bg-white p-3 text-sm"
              data-testid="audit-entry"
            >
              <p className="flex flex-wrap gap-x-4">
                <span className="font-semibold">{actionFa(e.action)}</span>
                <span className="text-zinc-500">
                  {formatJalaliDate(new Date(e.at))}، {formatTehranTime(new Date(e.at))}
                </span>
                {e.actorId ? (
                  <Link
                    href={`/audit?actorId=${e.actorId}`}
                    className="text-orange-800 hover:underline"
                  >
                    {e.actorName ?? 'بدون نام'}
                  </Link>
                ) : (
                  <span className="text-zinc-500">سیستم یا حساب پاک‌شده</span>
                )}
                {e.entityId && !q.has('entityId') && (
                  <Link
                    href={`/audit?entityId=${encodeURIComponent(e.entityId)}`}
                    className="text-orange-800 hover:underline"
                  >
                    همه‌ی کارهای این مورد
                  </Link>
                )}
              </p>
              {changes(e.before, e.after).length === 0 && (
                <p className="mt-2 text-zinc-500">جزئیاتی ثبت نشده.</p>
              )}
              <dl className="mt-2 space-y-1">
                {changes(e.before, e.after).map(([k, a, b]) => (
                  <div key={k} className="flex gap-2">
                    <dt className="shrink-0 text-zinc-500" dir="ltr">
                      {k}
                    </dt>
                    <dd className="line-clamp-2 break-all">
                      {e.before ? (
                        <>
                          <bdi>{a}</bdi> ← <bdi>{b}</bdi>
                        </>
                      ) : (
                        <bdi>{b}</bdi>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      )}
      <Pager href={`/audit?${q}`} page={n} pageSize={list.pageSize} total={list.total} />
    </main>
  );
}
