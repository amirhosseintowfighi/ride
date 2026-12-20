/**
 * Bootstrap staff roles from the command line (there is no UI for this in M1).
 *   pnpm --filter @ride/api user:role 09121234567 superadmin
 * Creates the user if needed and writes an AuditLog entry (actor = null, ip = "cli").
 */
import { iranMobileSchema, roleSchema } from '@ride/shared';
import { createPrisma } from '../src/db/client';

try {
  process.loadEnvFile('../../.env');
} catch {
  /* env from environment */
}

const [phoneArg, roleArg] = process.argv.slice(2);
const phone = iranMobileSchema.safeParse(phoneArg ?? '');
const role = roleSchema.safeParse(roleArg ?? '');
if (!phone.success || !role.success) {
  console.error('usage: user:role <iranian-mobile> <rider|moderator|editor|superadmin>');
  process.exit(1);
}

const prisma = createPrisma(process.env.DATABASE_URL ?? '');
try {
  await prisma.$transaction(async (tx) => {
    const before = await tx.user.findUnique({ where: { phoneE164: phone.data } });
    const after = await tx.user.upsert({
      where: { phoneE164: phone.data },
      update: { role: role.data },
      create: { phoneE164: phone.data, role: role.data },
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
    console.warn(`${phone.data} is now ${after.role}`);
  });
} finally {
  await prisma.$disconnect();
}
