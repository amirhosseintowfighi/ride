import { apiErrorSchema, meSchema, updateMeBodySchema } from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { deleteAccount } from '../account/delete';
import { toMe } from '../auth/service';
import type { AppDeps } from '../deps';

export const meRoutes =
  (deps: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook('preHandler', app.authenticate);

    app.get('/me', { schema: { tags: ['me'], response: { 200: meSchema } } }, async (req) => {
      const user = await deps.prisma.user.findUniqueOrThrow({ where: { id: req.auth!.userId } });
      return toMe(user);
    });

    app.patch(
      '/me',
      {
        schema: {
          tags: ['me'],
          summary: 'Update profile, weight and emergency contacts',
          body: updateMeBodySchema,
          response: { 200: meSchema },
        },
      },
      async (req) => {
        const { emergencyContacts, ...rest } = req.body;
        // dedupe contacts by phone, keep first occurrence
        const contacts = emergencyContacts?.filter(
          (c, i, all) => all.findIndex((o) => o.phoneE164 === c.phoneE164) === i,
        );
        const user = await deps.prisma.user.update({
          where: { id: req.auth!.userId },
          data: { ...rest, ...(contacts ? { emergencyContacts: contacts } : {}) },
        });
        return toMe(user);
      },
    );

    app.delete(
      '/me',
      {
        schema: {
          tags: ['me'],
          summary: 'Delete the account and everything of the rider, for good',
          response: { 204: z.null(), 409: apiErrorSchema },
        },
      },
      async (req, reply) => {
        await deleteAccount(deps.prisma, req.auth!.userId);
        return reply.code(204).send(null);
      },
    );
  };
