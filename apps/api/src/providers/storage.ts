import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

/** Inclusive byte range, as in an HTTP `Range: bytes=start-end` header. */
export interface ByteRange {
  start: number;
  end: number;
}

export interface StorageProvider {
  readonly name: string;
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** stream a local file (offline packs are hundreds of MB; never buffered in memory) */
  putFile(key: string, path: string, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  /** for HTTP Range responses (resumable pack downloads) */
  getStream(key: string, range?: ByteRange): Promise<Readable | null>;
  stat(key: string): Promise<{ bytes: number } | null>;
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
  async putFile(key: string, path: string, _contentType: string): Promise<void> {
    const p = this.pathFor(key);
    await mkdir(dirname(p), { recursive: true });
    const tmp = `${p}.part`;
    await pipeline(createReadStream(path), createWriteStream(tmp));
    await rename(tmp, p); // readers never see a half-written pack
  }
  async getStream(key: string, range?: ByteRange): Promise<Readable | null> {
    if (!(await this.exists(key))) return null;
    return createReadStream(this.pathFor(key), range ? { start: range.start, end: range.end } : {});
  }
  async stat(key: string): Promise<{ bytes: number } | null> {
    try {
      const st = await stat(this.pathFor(key));
      return st.isFile() ? { bytes: st.size } : null;
    } catch {
      return null;
    }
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
