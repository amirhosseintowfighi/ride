/**
 * Sample data for the test server for phones (D-070), after db:seed. Safe to repeat.
 *   pnpm --filter @ride/api seed:preview places   the sample place; before a pack is built
 *   pnpm --filter @ride/api seed:preview          also the demo account with its bike and trips
 */
import { buildApp } from '../src/app';
import { loadConfig } from '../src/config';
import { createDeps } from '../src/deps';
import { DEMO_PHONE } from '../src/preview/demo';
import { seedDemoAccount, seedSamplePlace } from '../src/preview/seed';

try {
  process.loadEnvFile('../../.env');
} catch {
  /* env from environment */
}

const deps = createDeps(loadConfig(), () => {});
const app = await buildApp(deps);
try {
  await seedSamplePlace(deps.prisma);
  if (process.argv[2] !== 'places')
    console.warn(`demo account ${DEMO_PHONE}: ${await seedDemoAccount(app, deps.prisma)}`);
} finally {
  await app.close();
}
