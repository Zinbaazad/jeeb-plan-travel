import bcrypt from 'bcryptjs';
import { createPrismaClient } from '@/runtime/database';
import { loadWebEnv, RuntimeEnvError } from '@/runtime/env';
import { requireLocalLegacy } from './environment.mjs';

/**
 * Idempotent seed: creates the first admin if it does not exist.
 * Run with `npm run seed:dev` against the local reference database.
 * Set SEED_ADMIN_PASSWORD and optionally SEED_ADMIN_USERNAME before running.
 */
async function main() {
  requireLocalLegacy();
  const username = process.env.SEED_ADMIN_USERNAME ?? 'admin';
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!password)
    throw new RuntimeEnvError('Set SEED_ADMIN_PASSWORD before running the admin seed.');
  const passwordHash = await bcrypt.hash(password, 12);
  const prisma = createPrismaClient(loadWebEnv());
  try {
    await prisma.user.upsert({
      where: { username },
      update: {},
      create: { username, passwordHash, fullName: 'مدیر سیستم', role: 'ADMIN', isActive: true },
    });
    console.log('Development password user ready.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof RuntimeEnvError ? error.message : 'Development seed failed.');
  process.exitCode = 1;
});
