import { withHttpBoundary } from '@/lib/http';
import { checkReadiness } from '@/services/ops/readiness';

export const dynamic = 'force-dynamic';

export const GET = withHttpBoundary('public', async () => {
  const checks = { database: await checkReadiness() };
  const healthy = checks.database === 'ok';
  return Response.json(
    { status: healthy ? 'healthy' : 'degraded', checks, timestamp: new Date().toISOString() },
    { status: healthy ? 200 : 503, headers: { 'Cache-Control': 'no-store' } },
  );
});
