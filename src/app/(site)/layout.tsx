import type { Viewport } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { SiteNavigation } from '@/components/layout/SiteNavigation';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { PilotAccountLink, PilotAccountProvider } from '@/components/pilot/PilotAccountProvider';
import { APP_NAME } from '@/lib/app-config';
import { t } from '@/lib/t';

export const viewport: Viewport = { viewportFit: 'cover' };

export default function SiteLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <PilotAccountProvider>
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
              <PilotAccountLink />
            </div>
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className="site-main">
          {children}
        </main>
      </div>
    </PilotAccountProvider>
  );
}
