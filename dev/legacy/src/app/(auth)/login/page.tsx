import { redirect } from 'next/navigation';
import { getSession } from '@legacy/lib/auth';
import { LoginForm } from './login-form';

export default async function LoginPage() {
  // A stale cookie is overwritten on the next successful login.
  const user = await getSession();
  if (user) redirect(user.role === 'ADMIN' ? '/admin/users' : '/');

  return <LoginForm />;
}
