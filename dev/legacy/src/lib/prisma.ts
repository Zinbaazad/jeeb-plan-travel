import 'server-only';
import type { PrismaClient } from '@prisma/client';
import { getWebEnv } from '@/lib/env';
import { createPrismaClient } from '@/runtime/database';
import { getLegacyEnv } from '@legacy/lib/env';

const local = globalThis as typeof globalThis & { legacyPrisma?: PrismaClient };
let prisma: PrismaClient | undefined;

export function getPrisma(): PrismaClient {
  if (prisma) return prisma;
  const config = getWebEnv();
  const development = config.nodeEnv === 'development';
  const logQueries = development && getLegacyEnv().PRISMA_LOG_QUERIES;
  prisma = local.legacyPrisma ?? createPrismaClient(config, { logQueries });
  if (development) local.legacyPrisma = prisma;
  return prisma;
}
