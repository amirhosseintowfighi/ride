import { otpRequestBodySchema, otpVerifyBodySchema, toPersianDigits } from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { deleteAccount } from '../account/delete';
import { codePage, donePage, phonePage } from '../account/page';
import type { AuthService } from '../auth/service';
import type { AppDeps } from '../deps';
import { AppError, forbidden } from '../lib/errors';

const MESSAGE_FA: Record<string, string> = {
  invalid_code: 'کد درست نیست.',
  code_expired: 'کد منقضی شده. کد تازه بگیرید.',
  too_many_attempts: 'تلاش‌ها زیاد شد. کد تازه بگیرید.',
  staff_account: 'این حساب مال یکی از مدیران است. اول باید مدیر کل نقشش را بردارد.',
};
const messageFa = (e: AppError) =>
  e.code === 'rate_limited'
    ? `درخواست زیاد بود. ${toPersianDigits(e.retryAfterS ?? 60)} ثانیه‌ی دیگر دوباره امتحان کنید.`
    : (MESSAGE_FA[e.code] ?? 'مشکلی پیش آمد. کمی بعد دوباره امتحان کنید.');

/**
 * Deleting an account without the app: for who has removed it, and for a blocked account, which
 * can't sign in. Google Play asks for such a page. Plain forms, no script.
 */
export const accountRoutes =
  ({ prisma }: AppDeps, auth: AuthService): FastifyPluginAsyncZod =>
  async (app) => {
    // only inside this plugin
    app.addContentTypeParser(
      'application/x-www-form-urlencoded',
      { parseAs: 'string', bodyLimit: 2048 },
      (_req, body, done) => done(null, Object.fromEntries(new URLSearchParams(String(body)))),
    );
    app.addHook('onRequest', async (req, reply) => {
      reply
        .type('text/html; charset=utf-8')
        .header(
          'content-security-policy',
          "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
        )
        .header('cache-control', 'no-store')
        .header('referrer-policy', 'same-origin');
      // no other site may make its visitors ask for codes
      if (req.method === 'POST' && req.headers['sec-fetch-site'] === 'cross-site')
        throw forbidden('cross_site');
    });
    const hidden = { schema: { hide: true } };

    app.get('/account/delete', hidden, async () => phonePage());

    app.post('/account/delete/code', hidden, async (req, reply) => {
      const body = otpRequestBodySchema.safeParse(req.body);
      if (!body.success)
        return reply.code(400).send(phonePage('شماره موبایل معتبر نیست. مثلاً ۰۹۱۲۱۲۳۴۵۶۷'));
      try {
        await auth.requestOtp(body.data.phone, req.visitorIp);
        return codePage(body.data.phone);
      } catch (e) {
        if (!(e instanceof AppError)) throw e;
        return reply.code(e.statusCode).send(phonePage(messageFa(e)));
      }
    });

    app.post('/account/delete', hidden, async (req, reply) => {
      const phone = otpRequestBodySchema.safeParse(req.body);
      if (!phone.success) return reply.code(400).send(phonePage('شماره موبایل معتبر نیست.'));
      const body = otpVerifyBodySchema.safeParse(req.body);
      if (!body.success)
        return reply.code(400).send(codePage(phone.data.phone, MESSAGE_FA.invalid_code));
      const { phone: phoneE164, code } = body.data;
      try {
        await auth.checkCode(phoneE164, code, req.visitorIp);
        const user = await prisma.user.findUnique({ where: { phoneE164 }, select: { id: true } });
        const result = user ? await deleteAccount(prisma, user.id) : 'none';
        if (result === 'none') await prisma.otpChallenge.deleteMany({ where: { phoneE164 } });
        return donePage(result);
      } catch (e) {
        if (!(e instanceof AppError)) throw e;
        return reply.code(e.statusCode).send(codePage(phoneE164, messageFa(e)));
      }
    });
  };
