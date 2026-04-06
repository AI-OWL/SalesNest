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
  Plus,
  UserPlus,
  ChevronRight,
  ListChecks,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { useEffect } from 'react';

type NavItem =
  | { label: string; href: string; icon: LucideIcon; exact: true }
  | { label: string; href: string; icon: LucideIcon; match: 'admin-course' }
  | { label: string; href: string; icon: LucideIcon; exact: false };

const NAV: NavItem[] = [
  { label: 'Overview', href: '/hatch/dashboard', icon: LayoutDashboard, exact: true },
  { label: 'Course', href: '/hatch/admin/course', icon: BookOpen, match: 'admin-course' },
  { label: 'Team Progress', href: '/hatch/team-progress', icon: BarChart3, exact: false },
  { label: 'Team', href: '/hatch/admin/team', icon: Users, exact: false },
  { label: 'Setup Wizard', href: '/hatch/setup', icon: Wand2, exact: false },
  { label: 'Settings', href: '/hatch/admin/settings', icon: Settings, exact: false },
];

function navActive(pathname: string, item: NavItem): boolean {
  if ('match' in item && item.match === 'admin-course') {
    return (
      pathname.startsWith('/hatch/admin/course') ||
      pathname.includes('/hatch/admin/preview/')
    );
  }
  if (item.href === '/hatch/team-progress') return pathname.startsWith('/hatch/team-progress');
  if (item.href === '/hatch/dashboard') return pathname === '/hatch/dashboard';
  if ('exact' in item && item.exact) return pathname === item.href;
  return pathname.startsWith(item.href);
}

function HatchSidebarSetupProgress() {
  const pathname = usePathname();
  const { checklist, fetchChecklist } = useHatchAdminStore();
  const setupCompleted = checklist?.all_completed ?? false;
  const completedCount = checklist?.completed_count ?? 0;
  const totalCount = checklist?.total_count ?? 7;
  const nextStep = checklist?.items?.find((i) => !i.completed);

  useEffect(() => {
    fetchChecklist();
  }, [fetchChecklist]);

  if (setupCompleted || !checklist) return null;

  const pct = totalCount ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <div className="mt-4 rounded-xl border border-border/70 bg-muted/25 p-3 shadow-sm dark:bg-muted/15">
      <div className="flex items-center gap-2 text-foreground">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <ListChecks className="h-4 w-4" strokeWidth={2} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold leading-tight">Setup progress</p>
          <p className="text-[11px] text-muted-foreground tabular-nums">
            {completedCount} of {totalCount} complete
          </p>
        </div>
      </div>

      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      {nextStep ? (
        <Link
          href={nextStep.route}
          className={cn(
            'mt-3 flex w-full items-center gap-2 rounded-lg border border-border/60 bg-background/80 px-3 py-2.5 text-left text-sm font-medium text-foreground',
            'transition-colors hover:border-primary/30 hover:bg-accent/50 dark:bg-background/40'
          )}
        >
          <span className="min-w-0 flex-1 truncate">{nextStep.label}</span>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        </Link>
      ) : null}

      <Link
        href="/hatch/setup"
        className={cn(
          'mt-2 block w-full text-center text-xs font-medium text-muted-foreground',
          'transition-colors hover:text-primary',
          pathname.startsWith('/hatch/setup') && 'text-primary'
        )}
      >
        Open setup wizard
      </Link>
    </div>
  );
}

export function HatchAdminSidebar() {
  const pathname = usePathname() || '';
  const paths = useHatchSetupPaths();

  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-14 z-40 flex w-[220px] flex-col overflow-y-auto border-r border-border',
        'bg-card text-card-foreground'
      )}
    >
      <div className="flex flex-col flex-1 min-h-0 px-3 pt-5 pb-4">
        <div className="flex items-center gap-2.5 px-1">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <GraduationCap className="h-5 w-5" />
          </div>
          <span className="text-lg font-semibold tracking-tight text-foreground">Hatch</span>
        </div>

        <Link
          href="/home"
          className="mt-2 ml-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
        >
          ← SalesNest
        </Link>

        <HatchSidebarSetupProgress />

        <nav className="mt-6 flex flex-col gap-0.5">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = navActive(pathname, item);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                  active
                    ? 'bg-muted text-foreground border-l-2 border-primary -ml-px pl-[11px]'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/60 border-l-2 border-transparent'
                )}
              >
                <Icon className="h-4 w-4 shrink-0 opacity-90" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto pt-6 border-t border-border">
          <p className="px-1 mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Quick
          </p>
          <div className="flex flex-wrap gap-1.5">
            <Link
              href={paths.courseCreate}
              className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1.5 text-[11px] font-medium text-foreground hover:bg-muted/80"
            >
              <Plus className="h-3.5 w-3.5" />
              Module
            </Link>
            <Link
              href={paths.invite}
              className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1.5 text-[11px] font-medium text-foreground hover:bg-muted/80"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Invite
            </Link>
            <Link
              href={paths.teamProgress}
              className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1.5 text-[11px] font-medium text-foreground hover:bg-muted/80"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Progress
            </Link>
          </div>
        </div>
      </div>
    </aside>
  );
}
