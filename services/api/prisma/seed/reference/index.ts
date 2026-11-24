/**
 * Reference seed — configuration every environment needs (including production):
 * cities, regulatory policy, service areas and document requirements.
 * Contains no users or personal data. Safe to re-run.
 */
import { createSeedClient } from '../lib/client.js';
import { seedReference } from './seed.js';

const prisma = createSeedClient();

seedReference(prisma)
  .then((city) => console.log(`Reference seed complete: city=${city}`))
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
