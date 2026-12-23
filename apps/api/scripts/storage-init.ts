/**
 * Create the S3 bucket if it doesn't exist (local versitygw / a fresh ArvanCloud bucket).
 *   pnpm --filter @ride/api storage:init
 */
import { CreateBucketCommand, HeadBucketCommand, S3Client } from '@aws-sdk/client-s3';

try {
  process.loadEnvFile('../../.env');
} catch {
  /* env from environment */
}

const e = process.env;
const bucket = e.S3_BUCKET ?? '';
if (!e.S3_ENDPOINT || !bucket) {
  console.error('S3_ENDPOINT and S3_BUCKET are required (see docs/ENV.md)');
  process.exit(1);
}
async function ensureBucket(client: S3Client, name: string): Promise<'exists' | 'created'> {
  try {
    await client.send(new HeadBucketCommand({ Bucket: name }));
    return 'exists';
  } catch {
    await client.send(new CreateBucketCommand({ Bucket: name }));
    return 'created';
  }
}
const client = new S3Client({
  endpoint: e.S3_ENDPOINT,
  region: e.S3_REGION || 'us-east-1',
  forcePathStyle: true,
  credentials: {
    accessKeyId: e.S3_ACCESS_KEY_ID ?? '',
    secretAccessKey: e.S3_SECRET_ACCESS_KEY ?? '',
  },
});
console.warn(`bucket ${bucket}: ${await ensureBucket(client, bucket)}`);
