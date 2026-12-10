import type { ReactNode } from 'react';
import { requireAdminPage } from '@/lib/admin-session';

export default async function AdminLayout({ children }: Readonly<{ children: ReactNode }>) {
  await requireAdminPage();
  return children;
}
