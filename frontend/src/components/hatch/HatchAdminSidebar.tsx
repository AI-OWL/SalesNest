'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  BookOpen,
  BarChart3,
  Users,
  Wand2,
  Settings,
  GraduationCap,
  Telescope,
  ChevronLeft,
  ChevronRight,
  Home,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  HATCH_SIDEBAR_W_COLLAPSED,
  HATCH_SIDEBAR_W_EXPANDED,
  useHatchAdminLayout,
} from './HatchAdminLayoutContext';
import { HATCH_ADMIN_SIDEBAR_BG } from './hatchUiTokens';
import { useHatchAdminStore } from '@/store/hatchAdminStore';

type NavItem =
  | { label: string; href: string; icon: LucideIcon; exact: true }
  | { label: string; href: string; icon: LucideIcon; match: 'admin-course' }
  | { label: string; href: string; icon: LucideIcon; exact: false };

const NAV: NavItem[] = [
  { label: 'Overview', href: '/hatch/dashboard', icon: LayoutDashboard, exact: true },
  { label: 'Company research', href: '/hatch/company-research', icon: Telescope, exact: false },
  { label: 'Course', href: '/hatch/admin/course', icon: BookOpen, match: 'admin-course' },
  { label: 'Team Progress', href: '/hatch/team-progress', icon: BarChart3, exact: false },
  { label: 'Team', href: '/hatch/admin/team', icon: Users, exact: false },
  { label: 'Setup Wizard', href: '/hatch/setup', icon: Wand2, exact: false },
  { label: 'Settings', href: '/hatch/admin/settings', icon: Settings, exact: false },
];

function navActive(pathname: string, item: NavItem): boolean {
  if ('match' in item && item.match === 'admin-course') {
    return pathname.startsWith('/hatch/admin/course') || pathname.includes('/hatch/admin/preview/');
  }
  if (item.href === '/hatch/team-progress') return pathname.startsWith('/hatch/team-progress');
  if (item.href === '/hatch/company-research') return pathname.startsWith('/hatch/company-research');
  if (item.href === '/hatch/dashboard') return pathname === '/hatch/dashboard';
  if ('exact' in item && item.exact) return pathname === item.href;
  return pathname.startsWith(item.href);
}

export function HatchAdminSidebar() {
  const pathname = usePathname() || '';
  const { collapsed, toggleCollapsed } = useHatchAdminLayout();
  const companyDna = useHatchAdminStore((s) => s.companyDna);
  const researchIndustry = (companyDna?.industry && companyDna.industry.trim()) || '';

  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-14 z-40 flex flex-col overflow-hidden',
        'border-r border-border/80 font-sans text-foreground dark:border-white/[0.06]',
        'transition-[width] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none',
      )}
      style={{
        width: collapsed ? HATCH_SIDEBAR_W_COLLAPSED : HATCH_SIDEBAR_W_EXPANDED,
        backgroundColor: HATCH_ADMIN_SIDEBAR_BG,
      }}
      aria-label="Hatch navigation"
    >
      <div className="flex min-h-0 flex-1 flex-col px-2.5 pb-3 pt-4">
        {/* Brand */}
        <div
          className={cn(
            'flex items-center gap-2.5',
            collapsed ? 'flex-col gap-2 px-0' : 'px-1',
          )}
        >
          <div
            className={cn(
              'flex shrink-0 items-center justify-center rounded-xl bg-[var(--sn-red)]/14 text-[var(--sn-red)] ring-1 ring-[var(--sn-red)]/20',
              collapsed ? 'h-10 w-10' : 'h-9 w-9',
            )}
          >
            <GraduationCap className={collapsed ? 'h-5 w-5' : 'h-5 w-5'} aria-hidden />
          </div>
          {!collapsed && (
            <span className="truncate text-lg font-semibold tracking-tight text-foreground">Hatch</span>
          )}
        </div>

        <Link
          href="/home"
          className={cn(
            'mt-3 flex items-center rounded-lg text-[11px] text-muted-foreground transition-colors hover:bg-[hsl(var(--hatch-admin-sidebar-hover))] hover:text-foreground',
            collapsed ? 'justify-center px-0 py-2' : 'ml-1 px-1.5 py-1.5',
          )}
          title="Back to SalesNest home"
        >
          {collapsed ? (
            <Home className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
          ) : (
            <span>← SalesNest</span>
          )}
        </Link>

        <nav className="mt-6 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overscroll-contain py-0.5">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = navActive(pathname, item);
            const isResearch = item.href === '/hatch/company-research';
            return (
              <Link
                key={item.href}
                href={item.href}
                title={
                  collapsed
                    ? isResearch && researchIndustry
                      ? `${item.label} · ${researchIndustry}`
                      : item.label
                    : undefined
                }
                className={cn(
                  'flex items-center rounded-xl text-sm font-medium transition-colors',
                  collapsed ? 'justify-center px-0 py-2.5' : 'gap-2 px-3 py-2.5',
                  active
                    ? 'border border-border/60 bg-[hsl(var(--hatch-admin-sidebar-hover))] text-foreground dark:border-white/[0.08]'
                    : 'border border-transparent text-muted-foreground hover:bg-[hsl(var(--hatch-admin-sidebar-hover))] hover:text-foreground',
                )}
              >
                <Icon
                  className={cn(
                    'h-[18px] w-[18px] shrink-0',
                    active ? 'text-[var(--sn-red)]' : 'opacity-90',
                  )}
                  aria-hidden
                />
                {!collapsed && (
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="min-w-0 truncate">{item.label}</span>
                    {isResearch && researchIndustry ? (
                      <span
                        className={cn(
                          'shrink-0 truncate rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide',
                          'border border-primary/25 bg-primary/10 text-primary',
                          'max-w-[7.5rem]',
                        )}
                        title={researchIndustry}
                      >
                        {researchIndustry}
                      </span>
                    ) : null}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto border-t border-border/60 pt-3">
          <button
            type="button"
            onClick={toggleCollapsed}
            className={cn(
              'flex w-full items-center rounded-lg border border-border/70 bg-[hsl(var(--hatch-admin-sidebar-hover))] text-muted-foreground transition-colors hover:bg-[hsl(var(--hatch-admin-sidebar-hover))] hover:text-foreground',
              collapsed ? 'justify-center px-0 py-2.5' : 'justify-between gap-2 px-3 py-2.5 text-left text-xs font-medium',
            )}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Expand Hatch sidebar' : 'Collapse Hatch sidebar'}
          >
            {!collapsed && <span className="text-foreground">Collapse</span>}
            {collapsed ? (
              <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
            ) : (
              <ChevronLeft className="h-4 w-4 shrink-0 opacity-70" aria-hidden />
            )}
          </button>
        </div>
      </div>
    </aside>
  );
}
