import type { FastifyReply, FastifyRequest } from 'fastify';
import { packCatalogSchema, packFileNameSchema } from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { AppError, notFound } from '../lib/errors';
import { packFileKey } from '../packs/catalog';
import type { StorageProvider } from '../providers/storage';

/** Parse a single-range `Range: bytes=…` header. null = serve the whole file; 'bad' = 416. */
export function parseRange(
  header: string | undefined,
  size: number,
): { start: number; end: number } | null | 'bad' {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === '' && m[2] === '')) return 'bad'; // multi-range or junk
  if (m[1] === '') {
    const suffix = Number(m[2]);
    if (suffix === 0) return 'bad';
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }
  const start = Number(m[1]);
  const end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  if (start >= size || end < start) return 'bad';
  return { start, end };
}

/** A versioned file from storage that never changes: ranges, ETag and `If-Range`. */
export async function sendFile(
  req: Pick<FastifyRequest, 'headers'>,
  reply: FastifyReply,
  storage: StorageProvider,
  file: { key: string; bytes: number; etag: string; type: string; head?: boolean },
) {
  const etag = `"${file.etag}"`;
  const ifRange = req.headers['if-range'];
  // If-Range with a different validator: the client's partial file is stale → send it all
  const range = ifRange && ifRange !== etag ? null : parseRange(req.headers.range, file.bytes);
  reply
    .header('accept-ranges', 'bytes')
    .header('etag', etag)
    .header('cache-control', 'public, max-age=31536000, immutable')
    .type(file.type);
  if (range === 'bad')
    return reply.code(416).header('content-range', `bytes */${file.bytes}`).send();
  reply.header('content-length', String(range ? range.end - range.start + 1 : file.bytes));
  if (range)
    reply.code(206).header('content-range', `bytes ${range.start}-${range.end}/${file.bytes}`);
  if (file.head) return reply.send();
  const body = await storage.getStream(file.key, range ?? undefined);
  if (!body) throw notFound('pack_file_missing');
  return reply.send(body);
}

/**
 * Offline packs: the published catalogue and resumable, checksummed file downloads.
 * URLs are versioned and immutable; ETag is the file's sha256 so `If-Range` resumes are safe.
 * In production a CDN sits in front (D-035) — this route is also the origin it pulls from.
 */
export const packRoutes =
  (deps: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    const { providers } = deps;

    app.get(
      '/packs',
      { schema: { tags: ['packs'], response: { 200: packCatalogSchema.pick({ packs: true }) } } },
      async (_req, reply) => {
        reply.header('cache-control', 'public, max-age=300');
        return { packs: await providers.tiles.listPacks() };
      },
    );

    const fileRoute = {
      schema: {
        tags: ['packs'],
        params: z.object({
          region: z.string().regex(/^[a-z0-9-]+$/),
          version: z.string().regex(/^[0-9a-z-]+$/),
          name: packFileNameSchema,
        }),
      },
    };

    const serve = (head: boolean) =>
      async function (
        req: {
          params: { region: string; version: string; name: z.infer<typeof packFileNameSchema> };
          headers: Record<string, string | string[] | undefined>;
        },
        reply: FastifyReply,
      ) {
        const { region, version, name } = req.params;
        const pack = (await providers.tiles.listPacks()).find((p) => p.regionKey === region);
        // an old version is gone once a new one is published; the app re-reads the catalogue
        if (pack && pack.version !== version) throw new AppError(410, 'pack_version_gone');
        const file = pack?.files.find((f) => f.name === name);
        if (!pack || !file) throw notFound();

        return sendFile(req, reply, providers.storage, {
          key: packFileKey(region, version, name),
          bytes: file.bytes,
          etag: file.sha256,
          type: name.endsWith('.sqlite') ? 'application/vnd.sqlite3' : 'application/vnd.pmtiles',
          head,
        });
      };

    app.get(
      '/packs/:region/:version/:name',
      { ...fileRoute, exposeHeadRoute: false },
      serve(false),
    );
    app.head('/packs/:region/:version/:name', fileRoute, serve(true));
  };
