import 'server-only';

export const API_URL = process.env.API_URL ?? 'http://localhost:4000';
/** the address people see: canonical links, the sitemap, link previews */
export const SITE_URL = process.env.SITE_URL ?? 'http://localhost:3001';
/** search engines are let in only where the site really lives */
export const INDEXABLE = SITE_URL.startsWith('https://');
