import { z } from 'zod';
import type { PrismaClient } from '../generated/prisma/client';
import type { JobHandler } from '../jobs/queue';
import type { NotificationProvider } from '../providers/notification';
import { claimName } from './repo';

/** Tells the owner what staff decided. The job holds only an id, so nothing personal stays in it. */
export const DECISION_SMS_JOB = 'business.decision';
const payloadSchema = z.union([
  z.object({ claim: z.string().uuid() }),
  z.object({ business: z.string().uuid() }),
]);
/** a long reason costs one SMS after the other; all of it is on the web */
const MAX_REASON = 100;

const RESULT_FA: Record<string, string> = {
  approved: 'تأیید شد',
  rejected: 'رد شد',
  suspended: 'تعلیق شد',
};

export function decisionSmsJob(
  prisma: PrismaClient,
  notification: NotificationProvider,
): JobHandler {
  return async (payload) => {
    const what = payloadSchema.parse(payload);
    // to the number they sign in with: it was checked by SMS, the contact number was not
    const members = { select: { user: { select: { phoneE164: true } } } };
    let to: { user: { phoneE164: string } }[];
    let status: string;
    let reason: string | null;
    let subject: string;
    if ('claim' in what) {
      const c = await prisma.placeClaim.findUnique({
        where: { id: what.claim },
        include: { place: { select: { name: true } }, business: { select: { members } } },
      });
      if (!c) return; // the account is gone
      ({ status, reason } = c);
      to = c.business.members;
      subject = `درخواستت برای «${claimName(c)}»`;
    } else {
      const b = await prisma.businessAccount.findUnique({
        where: { id: what.business },
        include: { members },
      });
      if (!b) return;
      ({ status, statusReason: reason } = b);
      to = b.members;
      subject = `کسب‌وکارت «${b.name}»`;
    }
    const result = RESULT_FA[status];
    if (!result) return; // sent in again meanwhile, so there is no decision to tell
    const why = reason && (reason.length > MAX_REASON ? `${reason.slice(0, MAX_REASON)}…` : reason);
    const text = `رکاب: ${subject} ${result}.${why ? ` دلیل: ${why}` : ''}`;
    for (const { user } of to) await notification.sendSms(user.phoneE164, text);
  };
}
