import {
  addDays,
  campaignBodySchema,
  creditBodySchema,
  isSamplePayment,
  MAX_DAYS_AHEAD,
  mySponsorshipSchema,
  ownerActionBodySchema,
  paymentSchema,
  placeStatsSchema,
} from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { businessAccess } from '../business/access';
import type { AppDeps } from '../deps';
import type { Prisma } from '../generated/prisma/client';
import { AppError, conflict, notFound } from '../lib/errors';
import {
  asDate,
  campaignsOf,
  checkRoom,
  creditExpired,
  lockCampaign,
  ownerAction,
  packagesOf,
  placeStats,
  refuseEmergency,
  regionOf,
  today,
} from '../sponsorship/repo';
import { CHECK_AFTER_MS, PAYMENT_CHECK_JOB, settlePayment } from '../sponsorship/payments';
import { enqueue } from '../jobs/queue';
import { ProviderError } from '../providers/errors';

const MAX_DRAFTS = 5;
const idParams = z.object({ id: z.string().uuid() });
function checkStart(day: string) {
  if (day < today() || day > addDays(today(), MAX_DAYS_AHEAD))
    throw new AppError(400, 'bad_start_day');
}

type PaymentRow = Prisma.SponsorshipPaymentGetPayload<{ include: { campaign: true } }>;
const toPayment = (p: PaymentRow) => ({
  id: p.id,
  campaignId: p.campaignId,
  placeName: p.campaign.placeName,
  packageName: p.campaign.packageName ?? '',
  amountToman: p.amountToman,
  sample: isSamplePayment(p.provider),
  mock: p.provider === 'mock',
  status: p.status,
});

/** Buying the «سپانسری» mark, and the numbers of a place. */
export const sponsorshipRoutes =
  ({ prisma, limiter, providers: { payment } }: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    const { mine, active, ownPlace, limitChanges } = businessAccess(prisma, limiter);
    app.addHook('preHandler', app.authenticate);
    app.addHook('preHandler', limitChanges);

    app.get(
      '/business/campaigns',
      { schema: { tags: ['business'], response: { 200: mySponsorshipSchema } } },
      async (req) => {
        const b = await mine(req);
        const [packages, campaigns] = await Promise.all([
          packagesOf(prisma, true),
          b ? campaignsOf(prisma, b.id) : [],
        ]);
        return { payment: payment.name, packages, campaigns };
      },
    );

    app.post(
      '/business/campaigns',
      {
        schema: {
          tags: ['business'],
          summary: 'A draft; it has the price of today and becomes a request when it is paid',
          body: campaignBodySchema,
          response: { 201: z.object({ id: z.string() }) },
        },
      },
      async (req, reply) => {
        const b = await active(req, true);
        const { placeId, packageId, label, startsOn } = req.body;
        const place = await ownPlace(b.id, placeId);
        refuseEmergency(place.categoryKey);
        checkStart(startsOn);
        const pack = await prisma.sponsorshipPackage.findUnique({ where: { id: packageId } });
        if (!pack?.active) throw conflict('package_gone');
        const drafts = { businessId: b.id, status: 'draft' as const };
        if ((await prisma.sponsorshipCampaign.count({ where: drafts })) >= MAX_DRAFTS)
          throw conflict('too_many_drafts');
        const { id } = await prisma.sponsorshipCampaign.create({
          data: {
            ...drafts,
            placeId,
            placeName: place.name,
            packageId,
            packageName: pack.name,
            placement: pack.placement,
            days: pack.days,
            priceToman: pack.priceToman,
            label,
            startsOn: asDate(startsOn),
            endsOn: asDate(addDays(startsOn, pack.days - 1)),
            regionKey: await regionOf(prisma, placeId),
          },
        });
        return reply.code(201).send({ id });
      },
    );

    app.delete(
      '/business/campaigns/:id',
      { schema: { tags: ['business'], params: idParams, response: { 204: z.null() } } },
      async (req, reply) => {
        const b = await active(req);
        const c = { id: req.params.id, businessId: b.id };
        const { count } = await prisma.sponsorshipCampaign.deleteMany({
          where: { ...c, status: 'draft' },
        });
        if (!count)
          throw (await prisma.sponsorshipCampaign.count({ where: c }))
            ? conflict('wrong_status')
            : notFound();
        return reply.code(204).send(null);
      },
    );

    app.post(
      '/business/campaigns/:id/pay',
      {
        schema: {
          tags: ['business'],
          summary: 'Checks that there is room, then gives the page of the payment provider',
          params: idParams,
          response: { 200: z.object({ id: z.string(), url: z.string() }) },
        },
      },
      async (req) => {
        const b = await active(req, true);
        if (payment.name === 'none') throw conflict('payment_off');
        const row = await prisma.$transaction(async (tx) => {
          const c = await lockCampaign(tx, req.params.id, b.id);
          if (!c) throw notFound();
          if (c.status !== 'draft') throw conflict('wrong_status');
          if (c.startsOn < asDate(today())) throw conflict('start_passed');
          if (!c.package?.active) throw conflict('package_gone');
          if (c.place?.businessId !== b.id) throw conflict('not_your_place');
          await checkRoom(tx, { ...c, placeId: c.place.id }, c.id);
          return tx.sponsorshipPayment.create({
            data: { campaignId: c.id, provider: payment.name, amountToman: c.priceToman! },
          });
        });
        const { reference, url } = await payment
          .start({ id: row.id, amountToman: row.amountToman, description: 'نشان سپانسری' })
          .catch((e: unknown) => {
            req.log.error(e);
            throw new AppError(502, 'payment_unreachable');
          });
        await prisma.$transaction([
          prisma.sponsorshipPayment.update({ where: { id: row.id }, data: { reference } }),
          enqueue(
            prisma,
            PAYMENT_CHECK_JOB,
            { payment: row.id },
            new Date(Date.now() + CHECK_AFTER_MS),
          ),
        ]);
        return { id: row.id, url };
      },
    );

    app.get(
      '/business/payments/:id',
      { schema: { tags: ['business'], params: idParams, response: { 200: paymentSchema } } },
      async (req) => {
        const b = await active(req);
        const p = await prisma.sponsorshipPayment.findFirst({
          where: { id: req.params.id, campaign: { businessId: b.id } },
          include: { campaign: true },
        });
        if (!p) throw notFound();
        return toPayment(p);
      },
    );

    app.post(
      '/business/payments/:id/confirm',
      {
        schema: {
          tags: ['business'],
          summary: 'The payer is back; asks the provider. Calling it again changes nothing',
          params: idParams,
          body: z.object({ result: z.record(z.string().max(40), z.string().max(200)) }),
          response: { 200: paymentSchema },
        },
      },
      async (req) => {
        // not `approved`: the money of somebody suspended a minute ago still has to be written down
        const b = await mine(req);
        if (!b) throw notFound('no_business');
        const done = await settlePayment(
          prisma,
          payment,
          { id: req.params.id, campaign: { businessId: b.id } },
          req.body.result,
        ).catch((e: unknown) => {
          if (!(e instanceof ProviderError)) throw e;
          req.log.error(e);
          throw new AppError(502, 'payment_unclear');
        });
        if (!done) throw notFound();
        return toPayment(done);
      },
    );

    app.post(
      '/business/campaigns/:id/action',
      {
        schema: {
          tags: ['business'],
          summary: 'Pause, go on or stop. No money back: the days left stay for another campaign',
          params: idParams,
          body: ownerActionBodySchema,
          response: { 204: z.null() },
        },
      },
      async (req, reply) => {
        const b = await active(req, true);
        await prisma.$transaction(async (tx) => {
          const c = await lockCampaign(tx, req.params.id, b.id);
          if (!c || c.priceToman === null) throw notFound();
          await ownerAction(tx, c, req.body.action);
        });
        return reply.code(204).send(null);
      },
    );

    app.post(
      '/business/campaigns/:id/credit',
      {
        schema: {
          tags: ['business'],
          summary: 'All the days left of a stopped campaign, as a new one that staff review',
          params: idParams,
          body: creditBodySchema,
          response: { 201: z.object({ id: z.string() }) },
        },
      },
      async (req, reply) => {
        const b = await active(req, true);
        const { placeId, label, startsOn } = req.body;
        const place = await ownPlace(b.id, placeId);
        refuseEmergency(place.categoryKey);
        checkStart(startsOn);
        const regionKey = await regionOf(prisma, placeId);
        const { id } = await prisma.$transaction(async (tx) => {
          const c = await lockCampaign(tx, req.params.id, b.id);
          if (!c) throw notFound();
          if (!c.creditDays) throw conflict('no_credit');
          if (creditExpired(c)) throw conflict('credit_expired');
          const period = {
            placeId,
            regionKey,
            startsOn: asDate(startsOn),
            endsOn: asDate(addDays(startsOn, c.creditDays - 1)),
          };
          await checkRoom(tx, period);
          await tx.sponsorshipCampaign.update({ where: { id: c.id }, data: { creditDays: 0 } });
          return tx.sponsorshipCampaign.create({
            data: {
              ...period,
              businessId: b.id,
              placeName: place.name,
              packageId: c.packageId,
              packageName: c.packageName,
              placement: c.placement,
              days: c.creditDays,
              priceToman: 0,
              label,
              creditFrom: c.id,
              creditExpiresOn: c.creditExpiresOn,
              status: 'pending_review',
            },
          });
        });
        return reply.code(201).send({ id });
      },
    );

    app.get(
      '/business/places/:id/stats',
      {
        schema: {
          tags: ['business'],
          summary: 'The last 30 days. Totals; who it was is not written down anywhere',
          params: idParams,
          response: { 200: placeStatsSchema },
        },
      },
      async (req) => {
        await ownPlace((await active(req)).id, req.params.id);
        return placeStats(prisma, req.params.id);
      },
    );
  };
