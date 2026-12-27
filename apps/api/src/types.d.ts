import type { Role } from '@ride/shared';

declare module 'fastify' {
  interface FastifyRequest {
    /** set by app.authenticate — role/status are read from the DB on every request */
    auth?: { userId: string; role: Role };
    /** the address a public limit counts; the web panel says it for its visitors (visitorPlugin) */
    visitorIp: string;
    /** set by audited() when the mutation wrote its own audit entry */
    auditWritten?: boolean;
  }
  interface FastifyContextConfig {
    /** required on every mutating /admin route (enforced at boot) */
    audit?: { action: string; entityType: string };
  }
  interface FastifyInstance {
    authenticate: (req: FastifyRequest) => Promise<void>;
    /** authenticate if there is a token; leaves `auth` empty for a visitor */
    identify: (req: FastifyRequest) => Promise<void>;
  }
}
