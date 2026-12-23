/**
 * The S3 provider against a real S3-compatible server (versitygw from infra/docker-compose.yml,
 * D-032). Run `pnpm --filter @ride/api storage:init` once to create the bucket.
 */
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { storageContract } from './providers/contracts';
import { S3StorageProvider } from './providers/s3Storage';

const e = process.env;
const make = () =>
  new S3StorageProvider({
    endpoint: e.S3_ENDPOINT ?? '',
    region: e.S3_REGION ?? 'us-east-1',
    bucket: e.S3_BUCKET ?? '',
    accessKeyId: e.S3_ACCESS_KEY_ID ?? '',
    secretAccessKey: e.S3_SECRET_ACCESS_KEY ?? '',
    prefix: `it-${randomUUID()}/`,
  });

describe('S3 config for integration tests', () => {
  it('is present (fails loudly rather than skipping)', () => {
    expect(e.S3_ENDPOINT, 'set S3_* in .env; see docs/ENV.md').toBeTruthy();
    expect(e.S3_BUCKET).toBeTruthy();
  });
});

storageContract(make);
