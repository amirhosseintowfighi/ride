import type { AdminUser, Me } from '@ride/shared';
import { formatNumberFa, USER_STATUS_FA } from '@ride/shared';
import { Icon } from '@ride/ui/web';
import { Pager } from '@/components/Pager';
import { Button, Empty, Field, Input, Note, PageHead, Select } from '@/components/ui';
import { ROLE_FA } from '@/lib/roles';
import { apiForRender, isSuperadmin } from '@/lib/session';
import { UserRow } from './UserRow';

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const n = Math.max(1, Number(sp.page) || 1);
  const status = sp.status && sp.status in USER_STATUS_FA ? sp.status : '';
  const q = new URLSearchParams({ ...(sp.q && { q: sp.q }), ...(status && { status }) });
  const base = `/users?${q}`;
  const here = `${base}&page=${n}`;
  if (!isSuperadmin(await apiForRender<Me>('/me', here)))
    return <Note>فقط مدیر کل حساب‌ها را می‌بیند.</Note>;
  const list = await apiForRender<{ items: AdminUser[]; total: number; pageSize: number }>(
    `/admin/users?${q}&page=${n}`,
    here,
  );
  return (
    <main className="space-y-6">
      <PageHead
        title="کاربران"
        note="تعلیق و مسدود کردن همان لحظه کاربر را بیرون می‌برد. با مسدود کردن، خطرهایی که گزارش کرده هم از نقشه برداشته می‌شود."
      />
      <form className="flex flex-wrap items-end gap-3">
        <div className="w-64 max-w-full">
          <Field label="شماره یا نام" htmlFor="q">
            <Input id="q" name="q" defaultValue={sp.q} />
          </Field>
        </div>
        <div className="w-40">
          <Field label="وضعیت" htmlFor="status">
            <Select id="status" name="status" defaultValue={status}>
              <option value="">همه</option>
              {Object.entries(USER_STATUS_FA).map(([k, fa]) => (
                <option key={k} value={k}>
                  {fa}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Button type="submit" variant="secondary">
          <Icon name="search" size={20} />
          جست‌وجو
        </Button>
        <span className="ms-auto text-muted">{formatNumberFa(list.total)} کاربر</span>
      </form>
      {list.items.length === 0 ? (
        <Empty>کسی پیدا نشد.</Empty>
      ) : (
        <ul className="space-y-3">
          {list.items.map((u) => (
            <UserRow key={`${u.id}-${u.status}`} user={u} roleFa={ROLE_FA[u.role]} />
          ))}
        </ul>
      )}
      <Pager href={base} page={n} pageSize={list.pageSize} total={list.total} />
    </main>
  );
}
