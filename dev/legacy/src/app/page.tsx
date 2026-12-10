import Link from 'next/link';
import { buttonVariants } from '@/components/UiComponents';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { APP_DESCRIPTION, APP_NAME } from '@/lib/app-config';
import { t } from '@/lib/t';

export default function HomePage() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-4xl flex-col px-6">
      <header className="flex items-center justify-between gap-4 py-4">
        <ThemeToggle />
        <Link
          href="/admin/users"
          className={buttonVariants({ variant: 'outline', className: 'min-h-11' })}
        >
          {t('home.adminAccess')}
        </Link>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center gap-4 pb-20 text-center">
        <h1 className="text-2xl font-bold">{APP_NAME}</h1>
        <p className="max-w-sm text-muted-foreground">{APP_DESCRIPTION}</p>
      </main>
    </div>
  );
}
