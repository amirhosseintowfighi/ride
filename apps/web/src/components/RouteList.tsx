import { kmFa, ratingFa, ROUTE_TAGS_FA, type CuratedRouteSummary } from '@ride/shared';
import Link from 'next/link';
import { getRoute } from '@/lib/api';
import { RoadsPicture } from './RoadsPicture';
import { difficultyOf, outOfTen, Rows } from './ui';

// ponytail: one cached call per route for its line; give the list a short line when there are many
export const linesOf = (routes: CuratedRouteSummary[]) =>
  Promise.all(routes.map(async (r) => (await getRoute(r.slug))?.line ?? []));

/** Where to, how far, and the shape of the road. */
export async function RouteList({ routes }: { routes: CuratedRouteSummary[] }) {
  if (!routes.length) return <p>هنوز مسیری منتشر نشده.</p>;
  const lines = await linesOf(routes);
  return (
    <Rows>
      {routes.map((r, i) => (
        <li key={r.id}>
          <Link
            href={`/routes/${r.slug}`}
            data-testid="route-row"
            className="ui-press flex items-center gap-4 px-4 py-4 -outline-offset-4 transition-colors hover:bg-bg sm:px-6"
          >
            {lines[i]!.length > 1 && (
              <RoadsPicture lines={[lines[i]!]} className="size-16 shrink-0 sm:size-20" />
            )}
            <span className="min-w-0 flex-1">
              <span className="block text-h2">{r.title}</span>
              <span className="block text-muted">
                سختی {outOfTen(difficultyOf(r))}
                {r.tags.length > 0 && `، ${r.tags.map((x) => ROUTE_TAGS_FA[x]).join('، ')}`}
              </span>
              {r.rating && <span className="block text-muted">{ratingFa(r.rating)}</span>}
            </span>
            {r.distanceM !== null && (
              <span className="shrink-0 text-base font-bold sm:text-h2">{kmFa(r.distanceM)}</span>
            )}
          </Link>
        </li>
      ))}
    </Rows>
  );
}
