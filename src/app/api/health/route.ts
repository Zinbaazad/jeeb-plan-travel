import { withHttpBoundary } from '@/lib/http';
import { checkDatabase } from '@/services/ops/database-health';

export const dynamic = 'force-dynamic';

/**
 * Liveness + readiness probe. Excluded from the auth proxy (see src/proxy.ts)
 * so orchestrators get a real 200/503 instead of a redirect.
 */
export const GET = withHttpBoundary('public', async () => {
  const checks = { database: await checkDatabase() };
  const healthy = checks.database === 'ok';
  return Response.json(
    { status: healthy ? 'healthy' : 'degraded', checks, timestamp: new Date().toISOString() },
    { status: healthy ? 200 : 503, headers: { 'Cache-Control': 'no-store' } },
  );
});
