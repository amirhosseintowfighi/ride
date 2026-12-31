import { contour, CONTOUR_SIZE } from '@ride/ui';

export const dynamic = 'force-static';

/** Used as a mask (globals.css), so one file does for both themes; inline it would be on every page. */
export const GET = () =>
  new Response(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CONTOUR_SIZE.join(' ')}"><path d="${contour}" fill="none" stroke="black" stroke-width="1.5"/></svg>`,
    {
      headers: { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400' },
    },
  );
