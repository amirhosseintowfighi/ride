import type { NextConfig } from 'next';

const dev = process.env.NODE_ENV === 'development';

/** Nothing from anybody else's server, ever: what isn't ours may not open inside Iran (D-058). */
const csp = [
  "default-src 'self'",
  // Next puts inline scripts into pages; a nonce would mean rendering every page for every visitor
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const config: NextConfig = {
  transpilePackages: ['@ride/bff', '@ride/models', '@ride/shared', '@ride/ui', '@ride/webmap'],
  poweredByHeader: false,
  // photos go through a Server Action; the API takes up to 10 MB (PHOTO_MAX_BYTES)
  experimental: { serverActions: { bodySizeLimit: '11mb' } },
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'content-security-policy', value: csp },
        { key: 'x-content-type-options', value: 'nosniff' },
        { key: 'referrer-policy', value: 'strict-origin-when-cross-origin' },
        {
          key: 'permissions-policy',
          value: 'geolocation=(self), camera=(), microphone=(), payment=()',
        },
      ],
    },
  ],
};

export default config;
