import { Sha256 } from './sha256';

/** The bytes on disk are the only resume state: kill the app at any point and nothing else is needed. */
export interface PartialFile {
  size(): number;
  append(bytes: Uint8Array): void;
  read(offset: number, length: number): Uint8Array;
  remove(): void;
}

export type PackErrorCode =
  | 'network'
  /** the server replaced this version (410): refresh the list and download the new one */
  | 'superseded'
  | 'server'
  | 'corrupt'
  | 'no_space';

export class PackError extends Error {
  constructor(public readonly code: PackErrorCode) {
    super(code);
    this.name = 'PackError';
  }
}

export interface DownloadOptions {
  url: string;
  bytes: number;
  sha256: string;
  file: PartialFile;
  signal: AbortSignal;
  onProgress?: (bytesOnDisk: number) => void;
  fetchImpl?: typeof fetch;
  chunkBytes?: number;
}

const CHUNK = 1024 * 1024;

export const aborted = (signal: AbortSignal) => {
  if (signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
};

/**
 * Downloads in Range chunks and appends each to disk. A lost connection costs at most one chunk, and
 * a paused or killed download continues from the file's current size. Resolves only after the whole
 * file matches the sha256; a mismatch deletes it.
 */
export async function downloadFile(o: DownloadOptions): Promise<void> {
  const chunk = o.chunkBytes ?? CHUNK;
  const doFetch = o.fetchImpl ?? fetch;
  let have = o.file.size();
  if (have > o.bytes) {
    o.file.remove();
    have = 0;
  }
  o.onProgress?.(have);
  while (have < o.bytes) {
    aborted(o.signal);
    const end = Math.min(have + chunk, o.bytes) - 1;
    let res: Response;
    let body: Uint8Array;
    try {
      res = await doFetch(o.url, {
        headers: { range: `bytes=${have}-${end}` },
        signal: o.signal,
      });
      // never read a body that isn't our range: a 200 here would be the whole file
      if (res.status !== 206) throw new PackError(res.status === 410 ? 'superseded' : 'server');
      body = new Uint8Array(await res.arrayBuffer());
    } catch (e) {
      aborted(o.signal);
      throw e instanceof PackError ? e : new PackError('network');
    }
    aborted(o.signal); // a removed pack must not be written back
    if (body.length !== end - have + 1) throw new PackError('network');
    try {
      o.file.append(body);
    } catch {
      throw new PackError('no_space');
    }
    have += body.length;
    o.onProgress?.(have);
  }
  if ((await hashFile(o.file, o.bytes, o.signal)) !== o.sha256) {
    o.file.remove();
    throw new PackError('corrupt');
  }
}

export async function hashFile(file: PartialFile, bytes: number, signal: AbortSignal) {
  const h = new Sha256();
  for (let at = 0; at < bytes; at += CHUNK / 4) {
    aborted(signal);
    h.update(file.read(at, Math.min(CHUNK / 4, bytes - at)));
    await new Promise((r) => setTimeout(r, 0)); // let the UI breathe
  }
  return h.hex();
}
