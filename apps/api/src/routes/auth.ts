import {
  apiErrorSchema,
  otpRequestBodySchema,
  otpRequestResponseSchema,
  otpVerifyBodySchema,
  refreshBodySchema,
  tokenPairSchema,
} from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AuthService } from '../auth/service';

export const authRoutes =
  (auth: AuthService): FastifyPluginAsyncZod =>
  async (app) => {
    app.post(
      '/auth/otp/request',
      {
        schema: {
          tags: ['auth'],
          summary: 'Send a one-time code by SMS (rate-limited per phone and per IP)',
          body: otpRequestBodySchema,
          response: { 202: otpRequestResponseSchema, 429: apiErrorSchema },
        },
      },
      async (req, reply) =>
        reply.code(202).send(await auth.requestOtp(req.body.phone, req.visitorIp)),
    );

    app.post(
      '/auth/otp/verify',
      {
        schema: {
          tags: ['auth'],
          summary: 'Exchange phone + code for tokens; creates the account on first sign-in',
          body: otpVerifyBodySchema,
          response: {
            200: tokenPairSchema,
            400: apiErrorSchema,
            403: apiErrorSchema,
            429: apiErrorSchema,
          },
        },
      },
      async (req) => auth.verifyOtp(req.body.phone, req.body.code, req.visitorIp),
    );

    app.post(
      '/auth/refresh',
      {
        schema: {
          tags: ['auth'],
          summary: 'Rotate the refresh token. A reused token revokes the whole session family.',
          body: refreshBodySchema,
          response: { 200: tokenPairSchema, 401: apiErrorSchema, 403: apiErrorSchema },
        },
      },
      async (req) => auth.refresh(req.body.refreshToken),
    );

    app.post(
      '/auth/logout',
      {
        schema: {
          tags: ['auth'],
          summary: 'Revoke this session',
          body: refreshBodySchema,
          response: { 204: z.null() },
        },
      },
      async (req, reply) => {
        await auth.logout(req.body.refreshToken);
        return reply.code(204).send(null);
      },
    );
  };
