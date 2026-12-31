/**
 * Bootstrap staff roles from the command line (there is no UI for this in M1).
 *   pnpm --filter @ride/api user:role 09121234567 superadmin
 * Several numbers get the same role. Creates the user if needed and writes an AuditLog entry (actor = null, ip = "cli").
 */
import { iranMobileSchema, roleSchema } from '@ride/shared';
import { createPrisma } from '../src/db/client';

try {
  process.loadEnvFile('../../.env');
} catch {
  /* env from environment */
}

const args = process.argv.slice(2);
const role = roleSchema.safeParse(args.pop() ?? '');
const phones = iranMobileSchema.array().min(1).safeParse(args);
if (!phones.success || !role.success) {
  console.error('usage: user:role <iranian-mobile>... <rider|moderator|editor|superadmin>');
  process.exit(1);
}

const prisma = createPrisma(process.env.DATABASE_URL ?? '');
try {
  for (const phoneE164 of phones.data)
    await prisma.$transaction(async (tx) => {
      const before = await tx.user.findUnique({ where: { phoneE164 } });
      const after = await tx.user.upsert({
        where: { phoneE164 },
        update: { role: role.data },
        create: { phoneE164, role: role.data },
      });
      await tx.auditLog.create({
        data: {
          action: 'user.setRole',
          entityType: 'User',
          entityId: after.id,
          before: before ? { role: before.role } : undefined,
          after: { role: after.role },
          ip: 'cli',
        },
      });
      console.warn(`${phoneE164} is now ${after.role}`);
    });
} finally {
  await prisma.$disconnect();
}
