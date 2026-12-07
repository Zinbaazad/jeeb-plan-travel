import { logger } from '@/lib/logger';
import { getPrisma } from '@/lib/prisma';

export async function checkDatabase(): Promise<'ok' | 'error'> {
  try {
    await getPrisma().$queryRaw`SELECT 1`;
    return 'ok';
  } catch {
    logger.error({ error_code: 'DATABASE_UNREACHABLE' }, 'Health check failed');
    return 'error';
  }
}
