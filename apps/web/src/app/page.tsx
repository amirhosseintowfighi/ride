import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { RouteList } from '@/components/RouteList';
import { SearchForm } from '@/components/SearchForm';
import { getCategories, getRoutes } from '@/lib/api';

export const metadata: Metadata = { alternates: { canonical: '/' } };

export default async function Home() {
  await connection(); // the build has no API to ask; the answers themselves are kept (FRESH_S)
  const [routes, categories] = await Promise.all([getRoutes(), getCategories()]);
  return (
    <div className="mx-auto w-full max-w-5xl space-y-10 px-4 py-8 sm:py-12">
      <div className="max-w-2xl space-y-5">
        <h1 className="text-4xl font-extrabold sm:text-5xl">با موتور کجا برویم؟</h1>
        <SearchForm />
      </div>
      <section aria-labelledby="routes" className="space-y-4">
        <h2 id="routes" className="text-2xl font-bold">
          مسیرهای پیشنهادی
        </h2>
        <RouteList routes={routes.slice(0, 5)} />
        {routes.length > 5 && (
          <Link href="/routes" className="inline-block py-2 font-bold text-go underline">
            همه‌ی مسیرها
          </Link>
        )}
      </section>
      <section aria-labelledby="near" className="space-y-4">
        <h2 id="near" className="text-2xl font-bold">
          روی نقشه پیدا کن
        </h2>
        <ul className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <li key={c.key}>
              <Link
                href={`/map?category=${c.key}`}
                className="flex min-h-12 items-center rounded-lg bg-verge px-4 font-medium hover:bg-edge"
              >
                {c.nameFa}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
