import type { AuditEntry, Me } from '@ride/shared';
import { formatJalaliDate, formatNumberFa, formatTehranTime } from '@ride/shared';
import { Icon } from '@ride/ui/web';
import Link from 'next/link';
import { Pager } from '@/components/Pager';
import { Empty, Note, PageHead, Tabs } from '@/components/ui';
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
    return <Note>فقط مدیر کل سابقه‌ی کارها را می‌بیند.</Note>;
  const list = await apiForRender<{ items: AuditEntry[]; total: number; pageSize: number }>(
    `/admin/audit?${q}&page=${n}`,
    here,
  );
  const area = q.get('area');
  return (
    <main className="space-y-6">
      <PageHead title="سابقه‌ی کارها" />
      <Tabs
        label="بخش"
        items={[
          { href: '/audit', label: 'همه', on: !q.size },
          ...Object.entries(AREAS).map(([k, label]) => ({
            href: `/audit?area=${k}`,
            label,
            on: k === area,
          })),
        ]}
      >
        {formatNumberFa(list.total)} کار
      </Tabs>
      {list.items.length === 0 ? (
        <Empty>کاری ثبت نشده.</Empty>
      ) : (
        <ul className="space-y-3">
          {list.items.map((e) => (
            <li key={e.id} className="card p-4" data-testid="audit-entry">
              <p className="flex flex-wrap gap-x-4">
                <span className="font-bold">{actionFa(e.action)}</span>
                <span className="text-muted">
                  {formatJalaliDate(new Date(e.at))}، {formatTehranTime(new Date(e.at))}
                </span>
                {e.actorId ? (
                  <Link href={`/audit?actorId=${e.actorId}`} className="link">
                    {e.actorName ?? 'بدون نام'}
                  </Link>
                ) : (
                  <span className="text-muted">سیستم یا حساب پاک‌شده</span>
                )}
                {e.entityId && !q.has('entityId') && (
                  <Link href={`/audit?entityId=${encodeURIComponent(e.entityId)}`} className="link">
                    همه‌ی کارهای این مورد
                  </Link>
                )}
              </p>
              {changes(e.before, e.after).length === 0 && (
                <p className="mt-2 text-muted">جزئیاتی ثبت نشده.</p>
              )}
              <dl className="mt-2 space-y-1">
                {changes(e.before, e.after).map(([k, a, b]) => (
                  <div key={k} className="flex gap-2">
                    <dt className="shrink-0 text-muted" dir="ltr">
                      {k}
                    </dt>
                    <dd className="line-clamp-2 break-all">
                      {e.before ? (
                        <>
                          <bdi>{a}</bdi>{' '}
                          <Icon name="next" size={16} label="شد" className="inline text-muted" />{' '}
                          <bdi>{b}</bdi>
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
