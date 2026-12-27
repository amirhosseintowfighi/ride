import { z } from 'zod';
import type { Prisma, PrismaClient } from '../generated/prisma/client';
import type { JobHandler } from '../jobs/queue';
import { RefundNotSent, type PaymentProvider } from '../providers/payment';
import { lockCampaign } from './repo';

/** the provider is asked while the campaign is locked, so that nothing is paid twice */
const ASKING_PROVIDER = { timeout: 30_000 };
const payloadSchema = z.object({ payment: z.string().uuid() });

/**
 * Writes down whether the money is there. `result` = what came back with the payer; without it
 * a «no» is not final, because they may still be on the page of the bank.
 */
export async function settlePayment(
  prisma: PrismaClient,
  provider: PaymentProvider,
  where: Prisma.SponsorshipPaymentWhereInput,
  result: Record<string, string> | null,
) {
  return prisma.$transaction(async (tx) => {
    const known = await tx.sponsorshipPayment.findFirst({ where });
    if (!known?.reference) return null;
    const c = (await lockCampaign(tx, known.campaignId))!;
    // read again: another request may have had the lock
    const p = await tx.sponsorshipPayment.findUniqueOrThrow({ where: { id: known.id } });
    if (p.status !== 'pending') return { ...p, campaign: c };
    // paid in another window meanwhile: this one is not verified, so it goes back by itself
    const receipt =
      c.status === 'draft' && p.provider === provider.name
        ? await provider.verify({
            reference: known.reference,
            amountToman: p.amountToman,
            result,
          })
        : null;
    if (!receipt && !result) return { ...p, campaign: c };
    // no check of the room here: the money is there, so staff have to look at it
    if (receipt)
      await tx.sponsorshipCampaign.update({
        where: { id: c.id },
        data: { status: 'pending_review' },
      });
    return tx.sponsorshipPayment.update({
      where: { id: p.id },
      data: receipt
        ? { status: 'paid', paidAt: new Date(), receipt: receipt.receipt }
        : { status: 'failed' },
      include: { campaign: true },
    });
  }, ASKING_PROVIDER);
}

/** The payer paid and closed the window: without this the money would go back and nobody knows. */
export const PAYMENT_CHECK_JOB = 'payment.check';
export const CHECK_AFTER_MS = 15 * 60_000;
export const checkPaymentJob =
  (prisma: PrismaClient, provider: PaymentProvider): JobHandler =>
  async (payload) => {
    await settlePayment(prisma, provider, { id: payloadSchema.parse(payload).payment }, null);
  };

/**
 * All the money of a rejected campaign goes back. Sent at most once: when it is not clear whether
 * it went out, staff look at the provider's panel instead of us trying again.
 */
export const REFUND_JOB = 'payment.refund';
export const refundJob =
  (prisma: PrismaClient, provider: PaymentProvider): JobHandler =>
  async (payload) => {
    const { payment: id } = payloadSchema.parse(payload);
    const move = async (
      from: 'due' | 'sending',
      data: Prisma.SponsorshipPaymentUncheckedUpdateManyInput,
    ) =>
      (await prisma.sponsorshipPayment.updateMany({ where: { id, refund: from }, data })).count > 0;

    // an earlier try died in the middle
    if (await move('sending', { refund: 'check' })) return;
    const p = await prisma.sponsorshipPayment.findUnique({ where: { id } });
    if (p?.refund !== 'due') return;
    if (p.provider !== provider.name || !p.receipt) {
      await move('due', { refund: 'check' });
      return;
    }
    if (!(await move('due', { refund: 'sending' }))) return;
    try {
      const { reference } = await provider.refund({
        receipt: p.receipt,
        amountToman: p.amountToman,
      });
      await move('sending', {
        refund: 'done',
        refundReference: reference,
        refundedAt: new Date(),
      });
    } catch (e) {
      await move('sending', { refund: e instanceof RefundNotSent ? 'due' : 'check' });
      if (e instanceof RefundNotSent) throw e; // the queue tries again
    }
  };
