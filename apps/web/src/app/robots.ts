import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { INDEXABLE, SITE_URL } from '@/lib/config';

export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection(); // the address belongs to the running server, not to the build
  if (!INDEXABLE) return { rules: { userAgent: '*', disallow: '/' } };
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/basemap/', '/search', '/account', '/business'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
