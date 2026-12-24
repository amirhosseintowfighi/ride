import '@fastify/multipart';
import { randomUUID } from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import sharp, { type Metadata } from 'sharp';
import { z } from 'zod';
import type { PrismaClient } from '../generated/prisma/client';
import type { JobHandler } from '../jobs/queue';
import { AppError } from '../lib/errors';
import type { StorageProvider } from '../providers/storage';

export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
export const PHOTO_MAX_EDGE = 2048;
export const THUMB_EDGE = 320;
export const MEDIUM_EDGE = 1024;
const ACCEPTED = new Set(['jpeg', 'png', 'webp', 'avif']);

export const PHOTO_THUMBNAILS_JOB = 'photo.thumbnails';
const thumbnailsPayload = z.object({ photoId: z.string().uuid() });

/**
 * Re-encode an upload: auto-rotate, cap at 2048 px, JPEG. sharp drops ALL metadata (EXIF incl.
 * GPS, camera serials) unless asked to keep it, and we never ask (D-033).
 */
export async function normaliseUpload(
  input: Buffer,
): Promise<{ jpeg: Buffer; width: number; height: number }> {
  let meta: Metadata;
  try {
    meta = await sharp(input, { limitInputPixels: 60_000_000 }).metadata();
  } catch {
    throw new AppError(415, 'unsupported_image');
  }
  if (!meta.format || !ACCEPTED.has(meta.format)) throw new AppError(415, 'unsupported_image');
  try {
    const { data, info } = await sharp(input, { limitInputPixels: 60_000_000 })
      .rotate()
      .resize({
        width: PHOTO_MAX_EDGE,
        height: PHOTO_MAX_EDGE,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({ quality: 85, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    return { jpeg: data, width: info.width, height: info.height };
  } catch {
    // the header was fine, the picture isn't
    throw new AppError(415, 'unsupported_image');
  }
}

export const photoKeys = (placeId: string, photoId: string) => ({
  original: `places/${placeId}/${photoId}/original.jpg`,
  thumb: `places/${placeId}/${photoId}/thumb.webp`,
  medium: `places/${placeId}/${photoId}/medium.webp`,
});

/** Small and medium pictures for the apps. */
export async function renditions(original: Buffer): Promise<{ thumb: Buffer; medium: Buffer }> {
  const render = (edge: number) =>
    sharp(original)
      .resize({ width: edge, height: edge, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  const [thumb, medium] = await Promise.all([render(THUMB_EDGE), render(MEDIUM_EDGE)]);
  return { thumb, medium };
}

/** The one photo (and its caption) of a multipart request, cleaned. */
export async function readPhoto(req: FastifyRequest) {
  let file: Buffer | null = null;
  let caption: string | null = null;
  try {
    for await (const part of req.parts()) {
      if (part.type === 'file' && part.fieldname === 'file') file = await part.toBuffer();
      else if (part.type === 'field' && part.fieldname === 'caption')
        caption = String(part.value).trim().slice(0, 200) || null;
    }
  } catch (e) {
    if ((e as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE')
      throw new AppError(413, 'photo_too_large');
    throw new AppError(400, 'invalid_multipart');
  }
  if (!file) throw new AppError(400, 'file_required');
  return { ...(await normaliseUpload(file)), caption };
}

export const PHOTO_LIMITS = {
  limits: { fileSize: PHOTO_MAX_BYTES, files: 1, fields: 2, fieldSize: 1000 },
};

export const newPhotoId = () => randomUUID();

/** Job: build thumb (320 px) and medium (1024 px) WebP renditions from the stored original. */
export function thumbnailsJob(prisma: PrismaClient, storage: StorageProvider): JobHandler {
  return async (payload) => {
    const { photoId } = thumbnailsPayload.parse(payload);
    const photo = await prisma.placePhoto.findUnique({ where: { id: photoId } });
    if (!photo) return; // deleted meanwhile: nothing to do
    const original = await storage.get(photo.storageKey);
    if (!original) throw new Error(`original missing: ${photo.storageKey}`);
    const keys = photoKeys(photo.placeId, photo.id);
    const { thumb, medium } = await renditions(original);
    await storage.put(keys.thumb, thumb, 'image/webp');
    await storage.put(keys.medium, medium, 'image/webp');
    await prisma.placePhoto.update({
      where: { id: photo.id },
      data: { thumbKey: keys.thumb, mediumKey: keys.medium },
    });
  };
}
