import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { iranMobileSchema } from '@ride/shared';
import { z } from 'zod';
import { assertNotProduction } from '../lib/devGuard';
import { notFound } from '../lib/errors';
import type { MockNotificationProvider } from '../providers/notification';

/**
 * Development-only helpers. Registration itself throws in production (boot failure), so these
 * routes can never be reachable there, regardless of other configuration.
 */
export const devRoutes =
  (notification: MockNotificationProvider, nodeEnv: string): FastifyPluginAsyncZod =>
  async (app) => {
    assertNotProduction('GET /dev/otp', nodeEnv);
    app.get(
      '/dev/otp',
      {
        schema: {
          tags: ['dev'],
          summary: 'DEV ONLY: last OTP sent by the mock SMS provider',
          querystring: z.object({ phone: iranMobileSchema }),
          response: { 200: z.object({ phoneE164: z.string(), code: z.string() }) },
        },
      },
      async (req) => {
        const code = notification.lastOtp(req.query.phone);
        if (!code) throw notFound('no_otp_sent');
        return { phoneE164: req.query.phone, code };
      },
    );
  };
