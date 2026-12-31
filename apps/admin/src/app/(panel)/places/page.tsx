import type { AdminPlace, Me, PlaceCategory } from '@ride/shared';
import { toPersianDigits } from '@ride/shared';
import { Icon } from '@ride/ui/web';
import Link from 'next/link';
import { Pager } from '@/components/Pager';
import { Button, Chip, Empty, Input, LinkButton, PageHead, Select } from '@/components/ui';
import { apiForRender, canWritePlaces } from '@/lib/session';
import { SOURCE_FA } from './fields';

interface Page {
  items: AdminPlace[];
  total: number;
  page: number;
  pageSize: number;
}

export default async function PlacesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const qs = new URLSearchParams();
  if (sp.q) qs.set('q', sp.q);
  if (sp.category) qs.set('category', sp.category);
  qs.set('page', String(Math.max(1, Number(sp.page) || 1)));
  const here = `/places?${qs}`;
  const [me, cats, page] = await Promise.all([
    apiForRender<Me>('/me', here),
    apiForRender<PlaceCategory[]>('/place-categories', here),
    apiForRender<Page>(`/admin/places?${qs}`, here),
  ]);
  const catFa = Object.fromEntries(cats.map((c) => [c.key, c.nameFa]));
  const pages = Math.max(1, Math.ceil(page.total / page.pageSize));
  const rest = new URLSearchParams(qs);
  rest.delete('page');
  const base = `/places${rest.size ? `?${rest}` : ''}`;

  return (
    <main className="space-y-6">
      <PageHead title="مکان‌ها">
        <LinkButton href="/places/categories" variant="quiet">
          دسته‌ها
        </LinkButton>
        {canWritePlaces(me) && (
          <LinkButton href="/places/new" className="ms-auto">
            <Icon name="plus" size={20} />
            افزودن مکان
          </LinkButton>
        )}
      </PageHead>
      <form className="flex flex-wrap gap-2" role="search">
        <Input
          name="q"
          defaultValue={sp.q}
          placeholder="جست‌وجوی نام"
          aria-label="جست‌وجوی نام"
          className="min-w-48 flex-1"
        />
        <Select
          name="category"
          defaultValue={sp.category ?? ''}
          aria-label="دسته"
          className="w-auto!"
        >
          <option value="">همه‌ی دسته‌ها</option>
          {cats.map((c) => (
            <option key={c.key} value={c.key}>
              {c.nameFa}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="secondary">
          <Icon name="search" size={20} />
          جست‌وجو
        </Button>
      </form>
      {page.items.length === 0 ? (
        <Empty>
          مکانی پیدا نشد. برای مکان‌های واقعی OSM دستور pnpm db:seed (یا data/osm/import.sh) را اجرا
          کن.
        </Empty>
      ) : (
        <div className="table-card">
          <table>
            <thead>
              <tr>
                <th>نام</th>
                <th>دسته</th>
                <th>منبع</th>
                <th>وضعیت</th>
                <th>عکس</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link href={`/places/${p.id}`} className="link">
                      {p.name}
                    </Link>
                  </td>
                  <td>{catFa[p.categoryKey] ?? p.categoryKey}</td>
                  <td>
                    {p.source === 'seed' ? (
                      <Chip tone="mock">{SOURCE_FA.seed}</Chip>
                    ) : (
                      SOURCE_FA[p.source]
                    )}
                  </td>
                  <td>
                    <Chip tone={p.verified ? 'good' : 'off'}>
                      {p.verified ? 'تأییدشده' : 'تأییدنشده'}
                    </Chip>
                  </td>
                  <td>{toPersianDigits(String(p.photos.length))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager href={base} page={page.page} pageSize={page.pageSize} total={page.total}>
        {toPersianDigits(String(page.total))} مکان · صفحه‌ی {toPersianDigits(String(page.page))} از{' '}
        {toPersianDigits(String(pages))}
      </Pager>
    </main>
  );
}
