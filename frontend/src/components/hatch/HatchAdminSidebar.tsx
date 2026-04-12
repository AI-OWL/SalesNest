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
} from 'lucide-react';
import { cn } from '@/lib/utils';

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

  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-14 z-40 flex w-[220px] flex-col overflow-y-auto border-r border-border',
        'bg-card text-card-foreground dark:border-white/10 dark:bg-card',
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

        <nav className="mt-8 flex flex-col gap-0.5">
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
                    ? 'bg-muted text-foreground'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                )}
              >
                <Icon className="h-4 w-4 shrink-0 opacity-90" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}