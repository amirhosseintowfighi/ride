import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { ProviderNotImplementedError } from './errors';

export interface StorageProvider {
  readonly name: string;
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  exists(key: string): Promise<boolean>;
  delete(key: string): Promise<void>;
}

/** Keys are POSIX-ish relative paths: "places/<id>/<photo>.jpg". No "..", no absolute paths. */
export function assertSafeKey(key: string): void {
  if (
    !/^[A-Za-z0-9][A-Za-z0-9._\-/]*$/.test(key) ||
    key.split('/').some((s) => s === '..' || s === '')
  ) {
    throw new RangeError(`unsafe storage key: ${key}`);
  }
}

/** Real implementation for dev and single-node deployments: files under a root directory. */
export class LocalStorageProvider implements StorageProvider {
  readonly name = 'local';
  private readonly root: string;
  constructor(rootDir: string) {
    this.root = resolve(rootDir);
  }

  private pathFor(key: string): string {
    assertSafeKey(key);
    const p = resolve(this.root, key);
    if (!p.startsWith(this.root + sep)) throw new RangeError(`unsafe storage key: ${key}`);
    return p;
  }

  async put(key: string, body: Buffer, _contentType: string): Promise<void> {
    const p = this.pathFor(key);
    await mkdir(dirname(p), { recursive: true });
    await writeFile(p, body);
  }
  async get(key: string): Promise<Buffer | null> {
    try {
      return await readFile(this.pathFor(key));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
  }
  async exists(key: string): Promise<boolean> {
    try {
      return (await stat(this.pathFor(key))).isFile();
    } catch {
      return false;
    }
  }
  async delete(key: string): Promise<void> {
    await rm(this.pathFor(key), { force: true });
  }
}

/** S3-compatible (ArvanCloud Object Storage / MinIO) — implemented in M2 with @aws-sdk/client-s3. */
export class S3StorageProvider implements StorageProvider {
  readonly name = 's3';
  constructor() {
    throw new ProviderNotImplementedError('storage:s3', 'M2');
  }
  put(): Promise<void> {
    throw new ProviderNotImplementedError('storage:s3', 'M2');
  }
  get(): Promise<Buffer | null> {
    throw new ProviderNotImplementedError('storage:s3', 'M2');
  }
  exists(): Promise<boolean> {
    throw new ProviderNotImplementedError('storage:s3', 'M2');
  }
  delete(): Promise<void> {
    throw new ProviderNotImplementedError('storage:s3', 'M2');
  }
}
