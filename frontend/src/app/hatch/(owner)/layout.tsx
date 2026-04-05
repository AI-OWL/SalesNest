'use client';

import { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  BookOpen,
  Settings,
  BarChart3,
  Wand2,
} from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { AppShell } from '@/components/layout';
import { SetupProgressStrip } from '@/features/hatch-admin/components/SetupProgressStrip';
import { cn } from '@/lib/utils';

const SIDE_NAV = [
  { label: 'Overview', href: '/hatch/dashboard', icon: LayoutDashboard, exact: true },
  { label: 'Team progress', href: '/hatch/team-progress', icon: BarChart3, exact: false },
  { label: 'Course', href: '/hatch/admin/course', icon: BookOpen, exact: false },
  { label: 'Team', href: '/hatch/admin/team', icon: Users, exact: false },
  { label: 'Setup wizard', href: '/hatch/setup', icon: Wand2, exact: false },
  { label: 'Settings', href: '/hatch/admin/settings', icon: Settings, exact: false },
] as const;

export default function HatchOwnerLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname() || '';

  return (
    <ProtectedRoute>
      <RoleProtectedRoute requiredRoles={['owner', 'admin']} fallbackPath="/home">
        <AppShell>
          <div className="min-h-screen">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 lg:py-8">
              <div className="flex flex-col lg:flex-row gap-8">
                <aside className="w-full lg:w-[220px] shrink-0 space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground px-2 mb-3">
                    Hatch
                  </p>
                  {SIDE_NAV.map((item) => {
                    const Icon = item.icon;
                    const active = item.exact
                      ? pathname === item.href
                      : pathname.startsWith(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={cn(
                          'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                          active
                            ? 'bg-primary/10 text-primary'
                            : 'text-muted-foreground hover:text-foreground hover:bg-muted/60',
                        )}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        {item.label}
                      </Link>
                    );
                  })}
                </aside>
                <div className="flex-1 min-w-0 space-y-6">
                  <SetupProgressStrip />
                  {children}
                </div>
              </div>
            </div>
          </div>
        </AppShell>
      </RoleProtectedRoute>
    </ProtectedRoute>
  );
}
