import { DELETE_FILES_JOB, deleteFilesJob } from '../account/delete';
import { DECISION_SMS_JOB, decisionSmsJob } from '../business/sms';
import type { AppDeps } from '../deps';
import { PHOTO_THUMBNAILS_JOB, thumbnailsJob } from '../places/photos';
import { checkPaymentJob, PAYMENT_CHECK_JOB, REFUND_JOB, refundJob } from '../sponsorship/payments';
import type { JobHandler } from './queue';

export function jobHandlers(
  deps: Pick<AppDeps, 'prisma' | 'providers'>,
): Record<string, JobHandler> {
  const { storage, notification, payment } = deps.providers;
  return {
    [PHOTO_THUMBNAILS_JOB]: thumbnailsJob(deps.prisma, storage),
    [DECISION_SMS_JOB]: decisionSmsJob(deps.prisma, notification),
    [PAYMENT_CHECK_JOB]: checkPaymentJob(deps.prisma, payment),
    [REFUND_JOB]: refundJob(deps.prisma, payment),
    [DELETE_FILES_JOB]: deleteFilesJob(storage),
  };
}
