import type { AdminPlace, Me, PlaceCategory } from '@ride/shared';
import { toPersianDigits } from '@ride/shared';
import Link from 'next/link';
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
  const link = (p: number) => {
    const n = new URLSearchParams(qs);
    n.set('page', String(p));
    return `/places?${n}`;
  };

  return (
    <main>
      <div className="mb-6 flex items-center gap-4">
        <h1 className="text-2xl font-bold">مکان‌ها</h1>
        <Link href="/places/categories" className="text-sm text-orange-800 hover:underline">
          دسته‌ها
        </Link>
        {canWritePlaces(me) && (
          <Link
            href="/places/new"
            className="ms-auto rounded-md bg-orange-700 px-4 py-2 text-sm text-white"
          >
            افزودن مکان
          </Link>
        )}
      </div>
      <form className="mb-4 flex gap-2" role="search">
        <input
          name="q"
          defaultValue={sp.q}
          placeholder="جست‌وجوی نام"
          aria-label="جست‌وجوی نام"
          className="h-10 flex-1 rounded-md border border-zinc-300 bg-white px-3 text-sm"
        />
        <select
          name="category"
          defaultValue={sp.category ?? ''}
          aria-label="دسته"
          className="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm"
        >
          <option value="">همه‌ی دسته‌ها</option>
          {cats.map((c) => (
            <option key={c.key} value={c.key}>
              {c.nameFa}
            </option>
          ))}
        </select>
        <button type="submit" className="rounded-md border border-zinc-300 bg-white px-4 text-sm">
          جست‌وجو
        </button>
      </form>
      {page.items.length === 0 ? (
        <p className="text-zinc-500">
          مکانی پیدا نشد. برای مکان‌های واقعی OSM دستور pnpm db:seed (یا data/osm/import.sh) را اجرا
          کن.
        </p>
      ) : (
        <table className="w-full bg-white text-sm">
          <thead className="text-zinc-500">
            <tr className="border-b">
              <th className="p-2 text-start">نام</th>
              <th className="p-2 text-start">دسته</th>
              <th className="p-2 text-start">منبع</th>
              <th className="p-2 text-start">وضعیت</th>
              <th className="p-2 text-start">عکس</th>
            </tr>
          </thead>
          <tbody>
            {page.items.map((p) => (
              <tr key={p.id} className="border-b border-zinc-100">
                <td className="p-2">
                  <Link href={`/places/${p.id}`} className="text-orange-800 hover:underline">
                    {p.name}
                  </Link>
                </td>
                <td className="p-2">{catFa[p.categoryKey] ?? p.categoryKey}</td>
                <td className="p-2">
                  <span className="rounded bg-zinc-100 px-2 py-0.5">{SOURCE_FA[p.source]}</span>
                </td>
                <td className="p-2">
                  {p.verified ? 'تأییدشده' : 'تأییدنشده'}
                  {p.premium && ' · ویژه'}
                </td>
                <td className="p-2">{toPersianDigits(String(p.photos.length))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <nav className="mt-4 flex items-center gap-4 text-sm" aria-label="صفحه‌ها">
        <span className="text-zinc-500">
          {toPersianDigits(String(page.total))} مکان · صفحه‌ی {toPersianDigits(String(page.page))}{' '}
          از {toPersianDigits(String(pages))}
        </span>
        {page.page > 1 && <Link href={link(page.page - 1)}>قبلی</Link>}
        {page.page < pages && <Link href={link(page.page + 1)}>بعدی</Link>}
      </nav>
    </main>
  );
}
