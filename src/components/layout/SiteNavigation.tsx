'use client';

import { Bookmark, CalendarDays, Compass } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { currentSiteDestination, siteDestinations } from '@/lib/navigation';
import { t } from '@/lib/t';

const icons = {
  '/': Compass,
  '/planner': CalendarDays,
  '/saved': Bookmark,
};

export function SiteNavigation() {
  const active = currentSiteDestination(usePathname());

  return (
    <nav aria-label={t('nav.primary')} className="site-nav">
      <ul className="site-nav-list">
        {siteDestinations.map(({ href, label }) => {
          const Icon = icons[href];
          return (
            <li key={href}>
              <Link
                aria-current={active === href ? 'page' : undefined}
                className="site-nav-link"
                href={href}
                prefetch={false}
              >
                <Icon aria-hidden="true" />
                <span>{t(label)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
