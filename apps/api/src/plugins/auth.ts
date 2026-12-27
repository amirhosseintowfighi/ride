import jwt from '@fastify/jwt';
import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import type { AccessClaims } from '../auth/service';
import { assertActive } from '../auth/service';
import { can, type Permission } from '../auth/rbac';
import type { AppDeps } from '../deps';
import { forbidden, unauthorized } from '../lib/errors';

export const authPlugin = fp(async (app: FastifyInstance, { deps }: { deps: AppDeps }) => {
  await app.register(jwt, {
    secret: deps.config.JWT_SECRET,
    sign: { algorithm: 'HS256', expiresIn: deps.config.ACCESS_TOKEN_TTL_S },
    verify: { algorithms: ['HS256'] },
  });

  // «active today», written once per rider and day by each API process
  let seen = { day: '', users: new Set<string>() };
  const countDay = async (userId: string) => {
    const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Tehran' });
    if (seen.day !== day) seen = { day, users: new Set() };
    if (seen.users.has(userId)) return;
    seen.users.add(userId);
    try {
      await deps.prisma.$executeRaw`INSERT INTO "UserDay" ("userId", day)
        VALUES (${userId}::uuid, ${day}::date) ON CONFLICT DO NOTHING`;
    } catch (e) {
      app.log.warn({ err: e }, 'could not count an active day');
    }
  };

  // for what is public but knows its riders: no token is fine, a bad one is not
  app.decorate('identify', async (req: FastifyRequest) => {
    if (req.headers.authorization) await app.authenticate(req);
  });

  app.decorate('authenticate', async (req: FastifyRequest) => {
    let claims: AccessClaims;
    try {
      claims = await req.jwtVerify<AccessClaims>();
    } catch {
      throw unauthorized('invalid_access_token');
    }
    // Role and status come from the DB, not the token: demotions and bans apply immediately.
    const user = await deps.prisma.user.findUnique({
      where: { id: claims.sub },
      select: { id: true, role: true, status: true },
    });
    if (!user) throw unauthorized('invalid_access_token');
    assertActive(user);
    req.auth = { userId: user.id, role: user.role };
    await countDay(user.id);
  });
});

/**
 * `req.visitorIp`: who a public limit counts. All visitors of the web panel arrive with the address
 * of its server, so it names the visitor in a header, which is believed only together with our key.
 */
export const visitorPlugin = fp(async (app: FastifyInstance, { key }: { key: string }) => {
  const expected = createHash('sha256').update(key).digest();
  app.decorateRequest('visitorIp', '');
  app.addHook('onRequest', async (req) => {
    const said = String(req.headers['x-visitor-ip'] ?? '');
    const given = createHash('sha256')
      .update(String(req.headers['x-web-key'] ?? ''))
      .digest();
    req.visitorIp = key && timingSafeEqual(given, expected) && isIP(said) ? said : req.ip;
  });
});

export function requirePermission(permission: Permission) {
  return async (req: FastifyRequest) => {
    if (!req.auth) throw unauthorized();
    if (!can(req.auth.role, permission)) throw forbidden('insufficient_role');
  };
}
