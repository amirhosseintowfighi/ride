import { DELETE_FILES_JOB, deleteFilesJob } from '../account/delete';
import { DECISION_SMS_JOB, decisionSmsJob } from '../business/sms';
import type { AppDeps } from '../deps';
import { PHOTO_THUMBNAILS_JOB, thumbnailsJob } from '../places/photos';
import type { JobHandler } from './queue';

export function jobHandlers(
  deps: Pick<AppDeps, 'prisma' | 'providers'>,
): Record<string, JobHandler> {
  const { storage, notification } = deps.providers;
  return {
    [PHOTO_THUMBNAILS_JOB]: thumbnailsJob(deps.prisma, storage),
    [DECISION_SMS_JOB]: decisionSmsJob(deps.prisma, notification),
    [DELETE_FILES_JOB]: deleteFilesJob(storage),
  };
}
