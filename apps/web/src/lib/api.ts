import 'server-only';
import type {
  CuratedRoute,
  CuratedRouteSummary,
  MotorcycleModel,
  OfflinePack,
  Overview,
  Place,
  PlaceCategory,
  ReviewKind,
  ReviewList,
  SharedTrip,
  SitemapEntries,
} from '@ride/shared';
import type { Basemap } from '@ride/webmap';
import { cache } from 'react';
import { API_URL } from './config';

/** How long a public page may be behind the admin. */
export const FRESH_S = 300;

/** null = 404. Anything else that isn't an answer throws, so the page kept from before stays up. */
async function read<T>(path: string, revalidate = FRESH_S): Promise<T | null> {
  const res = await fetch(API_URL + path, { next: { revalidate } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${res.status}: ${path}`);
  return (await res.json()) as T;
}
async function must<T>(path: string): Promise<T> {
  const v = await read<T>(path);
  if (v === null) throw new Error(`API 404: ${path}`);
  return v;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const SLUG = /^[A-Za-z0-9_-]{1,80}$/;

export const getCategories = cache(() => must<PlaceCategory[]>('/place-categories'));
export const getPlace = cache(async (id: string) =>
  UUID.test(id) ? read<Place>(`/places/${id}`) : null,
);
export const getRoutes = cache(() => must<CuratedRouteSummary[]>('/routes'));
export const getRoute = cache(async (slug: string) =>
  SLUG.test(slug) ? read<CuratedRoute>(`/routes/by-slug/${slug}`) : null,
);
export const getReviews = cache((kind: ReviewKind, id: string) =>
  must<ReviewList>(`/${kind}/${id}/reviews`),
);
/** a link that was taken back is gone at once */
export const getSharedTrip = cache(async (slug: string) =>
  SLUG.test(slug) ? read<SharedTrip>(`/shared/trips/${slug}`, 0) : null,
);
export const getModels = cache(() => must<MotorcycleModel[]>('/motorcycle-models'));
export const getSitemap = () => must<SitemapEntries>('/sitemap');

/** The country at low zoom first, then the packs that are drawn over it. */
export const getBasemaps = cache(async (): Promise<Basemap[]> => {
  const [overview, { packs }] = await Promise.all([
    must<{ map: Overview }>('/basemap'),
    must<{ packs: OfflinePack[] }>('/packs'),
  ]);
  return [
    ...(overview.map ? [{ url: overview.map.url.replace('/basemap/', '/basemap/overview/') }] : []),
    ...packs.map((p) => ({
      url: `/basemap/${p.regionKey}/${p.version}`,
      bbox: p.bbox,
    })),
  ];
});
