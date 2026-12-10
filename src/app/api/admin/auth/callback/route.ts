import { completeAdminLogin } from '@/lib/admin-oidc';
import { withHttpBoundary } from '@/lib/http';

export const GET = withHttpBoundary('private', completeAdminLogin);
