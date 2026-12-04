import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

/**
 * Idempotent seed: creates the first admin if it does not exist.
 * Run with `npm run db:seed` (Prisma passes DATABASE_URL through).
 * Set SEED_ADMIN_PASSWORD and optionally SEED_ADMIN_USERNAME before running.
 */
const prisma = new PrismaClient();

async function main() {
  const username = process.env.SEED_ADMIN_USERNAME ?? 'admin';
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!password) throw new Error('Set SEED_ADMIN_PASSWORD before running the admin seed.');
  const passwordHash = await bcrypt.hash(password, 12);

  const admin = await prisma.user.upsert({
    where: { username },
    update: {},
    create: { username, passwordHash, fullName: 'مدیر سیستم', role: 'ADMIN', isActive: true },
  });

  console.log(`Admin user ready: ${admin.username} (${admin.id})`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
