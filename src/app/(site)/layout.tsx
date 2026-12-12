import type { Viewport } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { buttonVariants } from '@/components/UiComponents';
import { SiteNavigation } from '@/components/layout/SiteNavigation';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { APP_NAME } from '@/lib/app-config';
import { t } from '@/lib/t';

export const viewport: Viewport = { viewportFit: 'cover' };

export default function SiteLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="site-shell">
      <a href="#main-content" className="site-skip-link sr-only focus:not-sr-only">
        {t('shell.skipToContent')}
      </a>
      <header className="site-header">
        <div className="site-header-inner">
          <Link className="site-wordmark" href="/">
            {APP_NAME}
          </Link>
          <SiteNavigation />
          <div className="site-header-actions">
            <ThemeToggle />
            <Link
              href="/admin"
              prefetch={false}
              className={buttonVariants({ variant: 'outline', className: 'min-h-11' })}
            >
              {t('home.adminAccess')}
            </Link>
          </div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="site-main">
        {children}
      </main>
    </div>
  );
}
