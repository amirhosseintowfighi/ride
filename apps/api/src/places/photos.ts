import { randomUUID } from 'node:crypto';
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
}

export const photoKeys = (placeId: string, photoId: string) => ({
  original: `places/${placeId}/${photoId}/original.jpg`,
  thumb: `places/${placeId}/${photoId}/thumb.webp`,
  medium: `places/${placeId}/${photoId}/medium.webp`,
});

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
    const render = (edge: number) =>
      sharp(original)
        .resize({ width: edge, height: edge, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer();
    await storage.put(keys.thumb, await render(THUMB_EDGE), 'image/webp');
    await storage.put(keys.medium, await render(MEDIUM_EDGE), 'image/webp');
    await prisma.placePhoto.update({
      where: { id: photo.id },
      data: { thumbKey: keys.thumb, mediumKey: keys.medium },
    });
  };
}
