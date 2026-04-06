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
  CheckCircle2,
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

  return (
    <div className="mt-4 pt-4 border-t border-border space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-muted-foreground">Setup</span>
        <span className="text-[11px] tabular-nums text-foreground">
          {completedCount}/{totalCount}
        </span>
      </div>
      <div className="h-1 rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full bg-primary transition-all duration-300"
          style={{ width: `${totalCount ? (completedCount / totalCount) * 100 : 0}%` }}
        />
      </div>
      <div className="max-h-28 overflow-y-auto space-y-0.5 pr-0.5">
        {checklist.items.map((step) => (
          <Link
            key={step.key}
            href={step.route}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[10px] leading-tight transition-colors',
              pathname === step.route
                ? 'bg-primary/10 text-primary'
                : step.completed
                  ? 'text-muted-foreground hover:text-foreground'
                  : 'text-foreground/90 hover:bg-muted'
            )}
          >
            {step.completed ? (
              <CheckCircle2 className="w-3 h-3 shrink-0 text-success" />
            ) : (
              <span className="w-3 h-3 shrink-0 rounded-full border border-border opacity-80" />
            )}
            <span className="truncate">{step.label}</span>
          </Link>
        ))}
      </div>
      {nextStep ? (
        <Link
          href={nextStep.route}
          className="flex items-center justify-center gap-1 w-full rounded-md py-1.5 text-[11px] font-medium text-primary hover:bg-primary/10"
        >
          Resume
          <ChevronRight className="w-3.5 h-3.5" />
        </Link>
      ) : null}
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
