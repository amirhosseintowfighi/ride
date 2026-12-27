import { kmFa, ratingFa, ROUTE_TAGS_FA, type CuratedRouteSummary } from '@ride/shared';
import Link from 'next/link';
import { getRoute } from '@/lib/api';
import { RouteShape } from './RouteShape';
import { difficultyOf, outOfTen } from './ui';

/** Routes as rows of a direction sign: where to, how far, and the shape of the road. */
export async function RouteList({ routes }: { routes: CuratedRouteSummary[] }) {
  if (!routes.length) return <p>هنوز مسیری منتشر نشده.</p>;
  // ponytail: one cached call per route for its line; give the list a short line when there are many
  const lines = await Promise.all(routes.map(async (r) => (await getRoute(r.slug))?.line ?? []));
  return (
    <ul className="sign divide-y-2 divide-white/40 px-4 sm:px-6">
      {routes.map((r, i) => (
        <li key={r.id}>
          <Link
            href={`/routes/${r.slug}`}
            data-testid="route-row"
            className="group flex items-center gap-4 py-4"
          >
            {lines[i]!.length > 1 && (
              <RouteShape line={lines[i]!} className="size-16 shrink-0 text-line sm:size-20" />
            )}
            <span className="min-w-0 flex-1">
              <span className="block text-xl font-bold group-hover:underline sm:text-2xl">
                {r.title}
              </span>
              <span className="block">
                سختی {outOfTen(difficultyOf(r))}
                {r.tags.length > 0 && `، ${r.tags.map((x) => ROUTE_TAGS_FA[x]).join('، ')}`}
              </span>
              {r.rating && <span className="block">{ratingFa(r.rating)}</span>}
            </span>
            {r.distanceM !== null && (
              <span className="shrink-0 text-xl font-extrabold sm:text-2xl">
                {kmFa(r.distanceM)}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
