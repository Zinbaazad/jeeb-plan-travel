import { withHttpBoundary } from '@/lib/http';

export const dynamic = 'force-dynamic';

export const GET = withHttpBoundary('public', () =>
  Response.json(
    { status: 'healthy', timestamp: new Date().toISOString() },
    { headers: { 'Cache-Control': 'no-store' } },
  ),
);
