import 'server-only';
import type { PrismaClient } from '@prisma/client';
import { getWebEnv } from '@/lib/env';
import { createPrismaClient } from '@/runtime/database';

const globalForPrisma = globalThis as unknown as { prismaGlobal?: PrismaClient };
let prisma: PrismaClient | undefined;

export function getPrisma(): PrismaClient {
  if (prisma) return prisma;

  const config = getWebEnv();
  prisma = globalForPrisma.prismaGlobal ?? createPrismaClient(config);

  // Keep the pool across hot reloads in local development.
  if (config.nodeEnv === 'development') globalForPrisma.prismaGlobal = prisma;
  return prisma;
}
