'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut } from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetTitle,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/UiComponents';
import { logoutAction } from '@legacy/actions/auth.actions';
import { t } from '@/lib/t';
import {
  isNavItemActive,
  visibleNavGroups,
  type NavGroup,
  type NavItem,
} from '@legacy/lib/navigation';
import { cn } from '@/lib/utils';
import { useAuth } from './AuthProvider';
import { Logo } from '@/components/layout/Logo';
import { useSidebar } from './SidebarContext';

function NavItemContent({
  item,
  isActive,
  collapsed,
}: {
  item: NavItem;
  isActive: boolean;
  collapsed: boolean;
}) {
  return (
    <div
      className={cn(
        'group flex items-center rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
        collapsed ? 'justify-center' : 'gap-3',
        isActive
          ? 'bg-primary/10 text-primary'
          : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground',
      )}
    >
      <item.icon className="size-4.5 shrink-0" aria-hidden="true" />
      {!collapsed && <span>{item.label}</span>}
    </div>
  );
}

/** Wraps children in a tooltip when the sidebar is collapsed (labels are hidden). */
function CollapsedTooltip({
  label,
  collapsed,
  children,
}: {
  label: string;
  collapsed: boolean;
  children: React.ReactNode;
}) {
  if (!collapsed) return <>{children}</>;
  return (
    <TooltipProvider delayDuration={0}>
      <Tooltip>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent side="end" sideOffset={8}>
          {label}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

function SidebarNav({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const user = useAuth();
  const groups = visibleNavGroups(user);

  const primaryGroups = groups.filter((g) => !g.adminOnly);
  const adminGroups = groups.filter((g) => g.adminOnly);

  const renderGroup = (group: NavGroup) => (
    <div key={group.title} className="space-y-1.5">
      {!collapsed && (
        <h3 className="px-2 text-xs font-semibold text-muted-foreground">{group.title}</h3>
      )}
      {group.items.map((item) => {
        const isActive = isNavItemActive(item.href, pathname);
        return (
          <CollapsedTooltip key={item.href} label={item.label} collapsed={collapsed}>
            <Link
              href={item.href}
              onClick={onNavigate}
              className="block"
              aria-current={isActive ? 'page' : undefined}
              aria-label={collapsed ? item.label : undefined}
            >
              <NavItemContent item={item} isActive={isActive} collapsed={collapsed} />
            </Link>
          </CollapsedTooltip>
        );
      })}
    </div>
  );

  return (
    <nav className="flex flex-1 flex-col overflow-y-auto px-3 py-4">
      <div className="space-y-5">{primaryGroups.map(renderGroup)}</div>
      {adminGroups.length > 0 && (
        <div className="space-y-3 border-t border-border/30 pt-4">
          {adminGroups.map(renderGroup)}
        </div>
      )}
      <div className="mt-3 border-t border-border/30 pt-3">
        <CollapsedTooltip label={t('auth.logout')} collapsed={collapsed}>
          <form action={logoutAction}>
            <button
              type="submit"
              className={cn(
                'flex w-full items-center rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground/50 transition-all duration-200 hover:bg-destructive/10 hover:text-destructive',
                collapsed ? 'justify-center' : 'gap-3',
              )}
            >
              <LogOut className="h-4.5 w-4.5 shrink-0" />
              {!collapsed && <span>{t('auth.logout')}</span>}
            </button>
          </form>
        </CollapsedTooltip>
      </div>
    </nav>
  );
}

export function Sidebar() {
  const { isCollapsed, isMobileOpen, setMobileOpen } = useSidebar();

  return (
    <>
      {/* Desktop / tablet */}
      <aside
        className={cn(
          'sticky top-0 z-50 hidden h-screen shrink-0 flex-col overflow-hidden border-e border-border bg-card/60 backdrop-blur-xl transition-[width] duration-300 ease-in-out md:flex',
          isCollapsed ? 'w-16' : 'w-60',
        )}
      >
        <div className="flex h-14 shrink-0 items-center justify-center border-b border-border px-5">
          <Link href="/">
            <Logo compact={isCollapsed} />
          </Link>
        </div>

        <SidebarNav collapsed={isCollapsed} />
      </aside>

      {/* Mobile drawer */}
      <Sheet open={isMobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="start" className="flex w-60 flex-col p-0">
          <SheetTitle className="sr-only">{t('nav.menuTitle')}</SheetTitle>
          <div className="flex h-14 shrink-0 items-center justify-center border-b border-border px-5">
            <Link href="/" onClick={() => setMobileOpen(false)}>
              <Logo />
            </Link>
          </div>
          <SidebarNav collapsed={false} onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
}
