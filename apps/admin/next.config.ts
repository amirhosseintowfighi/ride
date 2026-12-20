import type { NextConfig } from 'next';

const config: NextConfig = {
  // workspace packages ship TypeScript source
  transpilePackages: ['@ride/shared'],
  // no telemetry/network calls needed at runtime; fonts are bundled locally
  poweredByHeader: false,
};

export default config;
