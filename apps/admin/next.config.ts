import type { NextConfig } from 'next';

const config: NextConfig = {
  // workspace packages ship TypeScript source
  transpilePackages: ['@ride/bff', '@ride/shared', '@ride/ui', '@ride/geo', '@ride/webmap'],
  // no telemetry/network calls needed at runtime; fonts are bundled locally
  poweredByHeader: false,
  // place photos go through a Server Action; the API caps uploads at 10 MB (PHOTO_MAX_BYTES)
  experimental: { serverActions: { bodySizeLimit: '11mb' } },
};

export default config;
