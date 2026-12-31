import type { Metadata } from 'next';
import { Icon, Illustration } from '@ride/ui/web';
import Link from 'next/link';
import { connection } from 'next/server';
import { RoadsPicture } from '@/components/RoadsPicture';
import { linesOf, RouteList } from '@/components/RouteList';
import { SearchForm } from '@/components/SearchForm';
import { placeIcon } from '@/components/ui';
import { getCategories, getRoutes } from '@/lib/api';

export const metadata: Metadata = { alternates: { canonical: '/' } };
const ON_PICTURE = 40;

export default async function Home() {
  await connection(); // the build has no API to ask; the answers themselves are kept (FRESH_S)
  const [routes, categories] = await Promise.all([getRoutes(), getCategories()]);
  const lines = await linesOf(routes.slice(0, ON_PICTURE));
  return (
    <div className="relative isolate">
      <div aria-hidden className="contour absolute inset-x-0 -top-20 -z-10 h-[44rem]" />
      <div className="mx-auto w-full max-w-6xl space-y-14 px-4 pb-16 sm:space-y-20">
        <div className="relative grid items-end pt-8 md:min-h-[26rem] md:grid-cols-2 md:items-center md:pt-4">
          <Illustration
            name="ride"
            className="order-first mb-6 w-full max-w-md justify-self-center md:order-last md:mb-0 md:max-w-none"
          />
          <div className="relative space-y-6">
            <h1 className="text-display sm:text-5xl sm:leading-tight">با موتور کجا برویم؟</h1>
            <div className="max-w-lg md:-me-24 md:max-w-none">
              <SearchForm over="home" />
            </div>
          </div>
        </div>
        <section aria-labelledby="routes" className="space-y-5">
          <h2 id="routes" className="text-h1">
            مسیرهای پیشنهادی
          </h2>
          <RouteList routes={routes.slice(0, 5)} />
          {routes.length > 5 && (
            <Link href="/routes" className="link inline-flex min-h-12 items-center">
              همه‌ی مسیرها
            </Link>
          )}
        </section>
        <section aria-labelledby="near" className="card relative overflow-hidden">
          <div className="grid gap-6 p-5 sm:p-8 md:grid-cols-[1fr_1.4fr] md:items-center md:gap-10">
            <div className="space-y-5">
              <h2 id="near" className="text-h1">
                روی نقشه پیدا کن
              </h2>
              <ul className="flex flex-wrap gap-2">
                {categories.map((c) => (
                  <li key={c.key}>
                    <Link
                      href={`/map?category=${c.key}`}
                      className="ui-press flex min-h-12 items-center gap-2 rounded-sheet border border-control-line px-4 font-medium transition-colors hover:border-accent"
                    >
                      <Icon name={placeIcon(c.icon)} size={20} className="text-accent-text" />
                      {c.nameFa}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <RoadsPicture lines={lines} className="order-first w-full md:order-last" />
          </div>
        </section>
      </div>
    </div>
  );
}
