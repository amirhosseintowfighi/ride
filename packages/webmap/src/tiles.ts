import type { RangeResponse, Source } from 'pmtiles';

/**
 * One download for a piece of the file that several want at the same moment. MapLibre does ask
 * twice for a tile, and Chrome's cache then now and then breaks one of the two answers off: a hole
 * in the map (D-064). Whoever gives up only stops waiting; the rest of a few kB still arrives.
 */
export function shared(source: Source): Source {
  const running = new Map<string, Promise<RangeResponse>>();
  return {
    getKey: () => source.getKey(),
    getBytes: async (offset, length, signal, etag) => {
      const key = `${offset}+${length} ${etag ?? ''}`;
      let piece = running.get(key);
      if (!piece) {
        piece = source.getBytes(offset, length, undefined, etag);
        running.set(key, piece);
        const done = () => running.delete(key);
        piece.then(done, done);
      }
      const r = await (signal ? Promise.race([piece, aborted(signal)]) : piece);
      // a copy: the map gives its bytes away to the worker
      return { ...r, data: r.data.slice(0) };
    },
  };
}

const aborted = (signal: AbortSignal) =>
  new Promise<never>((_, reject) => {
    const stop = () => reject(signal.reason);
    if (signal.aborted) stop();
    else signal.addEventListener('abort', stop, { once: true });
  });
