import { defineConfig } from 'prisma/config';

// Prisma 7 reads the connection URL from here (not from schema.prisma).
// `pnpm` scripts load ../../.env via Node's --env-file; for the Prisma CLI we load it here.
try {
  process.loadEnvFile('../../.env');
} catch {
  // no .env — rely on the real environment (CI, production)
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // `prisma generate` needs no database; migrate commands fail clearly if this is empty.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
