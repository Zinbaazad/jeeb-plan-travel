import { Button } from '@/components/UiComponents';
import { requireAdminPage } from '@/lib/admin-session';
import { t } from '@/lib/t';

export default async function AdminPage() {
  await requireAdminPage();

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 p-6">
      <h1 className="text-2xl font-bold">{t('admin.page.title')}</h1>
      <form method="post" action="/api/admin/auth/logout">
        <Button type="submit" variant="outline" className="min-h-11">
          {t('admin.page.logout')}
        </Button>
      </form>
    </main>
  );
}
