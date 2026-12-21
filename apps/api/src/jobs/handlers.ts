import type { AppDeps } from '../deps';
import { PHOTO_THUMBNAILS_JOB, thumbnailsJob } from '../places/photos';
import type { JobHandler } from './queue';

export function jobHandlers(
  deps: Pick<AppDeps, 'prisma' | 'providers'>,
): Record<string, JobHandler> {
  return { [PHOTO_THUMBNAILS_JOB]: thumbnailsJob(deps.prisma, deps.providers.storage) };
}
