import { beginAdminLogin } from '@/lib/admin-oidc';
import { withHttpBoundary } from '@/lib/http';

export const GET = withHttpBoundary('private', beginAdminLogin);
