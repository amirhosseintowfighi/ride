import type { Me, MotorcycleModel } from '@ride/shared';
import { formatNumberFa } from '@ride/shared';
import Link from 'next/link';
import { apiForRender, canWriteCatalog } from '@/lib/session';
import { CATEGORY_FA } from './fields';

export default async function CatalogPage() {
  const [me, models] = await Promise.all([
    apiForRender<Me>('/me', '/catalog'),
    apiForRender<MotorcycleModel[]>('/motorcycle-models', '/catalog'),
  ]);

  return (
    <main>
      <div className="mb-6 flex items-center">
        <h1 className="text-2xl font-bold">کاتالوگ موتورسیکلت</h1>
        {canWriteCatalog(me) && (
          <Link
            href="/catalog/new"
            className="ms-auto rounded-md bg-orange-700 px-4 py-2 text-sm text-white"
          >
            افزودن مدل
          </Link>
        )}
      </div>
      {models.length === 0 ? (
        <p className="text-zinc-500">
          هنوز مدلی ثبت نشده. برای داده‌ی نمونه دستور pnpm db:seed را اجرا کن.
        </p>
      ) : (
        <table className="w-full bg-white text-sm">
          <thead className="text-zinc-500">
            <tr className="border-b">
              <th className="p-2 text-start">مدل</th>
              <th className="p-2 text-start">دسته</th>
              <th className="p-2 text-start">باک</th>
              <th className="p-2 text-start">وزن</th>
              <th className="p-2 text-start">پارامترها</th>
              <th className="p-2 text-start">منبع</th>
            </tr>
          </thead>
          <tbody>
            {models.map((m) => (
              <tr key={m.id} className="border-b border-zinc-100">
                <td className="p-2" dir="ltr">
                  <Link href={`/catalog/${m.id}`} className="text-orange-800 hover:underline">
                    {m.make} {m.model} ({m.yearFrom}
                    {m.yearTo ? `–${m.yearTo}` : '+'})
                  </Link>
                </td>
                <td className="p-2">{CATEGORY_FA[m.category]}</td>
                <td className="p-2">{formatNumberFa(m.tankL, { fractionDigits: 1 })} لیتر</td>
                <td className="p-2">
                  {formatNumberFa(m.massKg)} کیلوگرم{!m.massIncludesFuel && ' (بدون سوخت)'}
                </td>
                <td className="p-2">
                  {m.paramSource === 'estimate' ? 'تخمین مهندسی' : 'داده‌ی سازنده'}
                </td>
                <td className="p-2">
                  {m.source === 'seed' ? (
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-900">نمونه</span>
                  ) : (
                    m.source
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
