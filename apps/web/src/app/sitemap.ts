import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { getSitemap } from '@/lib/api';
import { SITE_URL } from '@/lib/config';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const { places, routes } = await getSitemap();
  return [
    ...['', '/map', '/routes', '/terms'].map((p) => ({ url: SITE_URL + p })),
    ...routes.map((r) => ({ url: `${SITE_URL}/routes/${r.slug}`, lastModified: r.updatedAt })),
    ...places.map((p) => ({ url: `${SITE_URL}/places/${p.id}`, lastModified: p.updatedAt })),
  ];
}
