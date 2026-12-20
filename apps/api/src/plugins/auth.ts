import jwt from '@fastify/jwt';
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
  });
});

export function requirePermission(permission: Permission) {
  return async (req: FastifyRequest) => {
    if (!req.auth) throw unauthorized();
    if (!can(req.auth.role, permission)) throw forbidden('insufficient_role');
  };
}
