'use client';

import { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { LayoutDashboard, Users, BookOpen, Settings, BarChart3 } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { AppShell } from '@/components/layout';
import { SetupProgressStrip } from '@/features/hatch-admin/components/SetupProgressStrip';
import { cn } from '@/lib/utils';

interface HatchAdminLayoutProps {
  children: ReactNode;
}

const navItems = [
  {
    label: 'Dashboard',
    href: '/hatch/dashboard',
    icon: LayoutDashboard,
    exact: true,
  },
  {
    label: 'Team',
    href: '/hatch/admin/team',
    icon: Users,
    exact: false,
  },
  {
    label: 'Course',
    href: '/hatch/admin/course',
    icon: BookOpen,
    exact: false,
  },
  {
    label: 'Team Progress',
    href: '/hatch/team-progress',
    icon: BarChart3,
    exact: false,
  },
  {
    label: 'Settings',
    href: '/hatch/admin/settings',
    icon: Settings,
    exact: false,
  },
];

export default function HatchAdminLayout({ children }: HatchAdminLayoutProps) {
  const pathname = usePathname();

  // Check if we're on a preview page (special case)
  const isPreviewPage = pathname.includes('/preview/');

  return (
    <ProtectedRoute>
      <RoleProtectedRoute requiredRoles={['owner', 'admin']} fallbackPath="/home">
        <AppShell>
        <div className="min-h-screen ">
          {/* Top Navigation Bar */}
          <div className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-10">
            <div className="max-w-6xl mx-auto px-6">
              <div className="flex items-center justify-between h-14">
                {/* Title */}
                <div className="flex items-center gap-6">
                  <h1 className="text-lg font-bold text-foreground">Hatch Admin</h1>

                  {/* Nav tabs */}
                  <nav className="flex items-center gap-1">
                    {navItems.map((item) => {
                      const Icon = item.icon;
                      const isActive = item.exact
                        ? pathname === item.href
                        : pathname.startsWith(item.href);

                      let navActive = false;
                      if (item.href === '/hatch/team-progress') {
                        navActive = pathname.startsWith('/hatch/team-progress');
                      } else if (item.href === '/hatch/dashboard') {
                        navActive = pathname === '/hatch/dashboard';
                      } else if (item.href === '/hatch/admin/course') {
                        navActive =
                          (isActive || isPreviewPage) && pathname.includes('/hatch/admin');
                      } else {
                        navActive = isActive && !isPreviewPage;
                      }

                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={cn(
                            'flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                            navActive
                              ? 'bg-primary/10 text-primary'
                              : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                          )}
                        >
                          <Icon className="w-4 h-4" />
                          {item.label}
                        </Link>
                      );
                    })}
                  </nav>
                </div>
              </div>
            </div>
          </div>

          {/* Setup progress strip (Stripe-style: only when incomplete) */}
          <div className="max-w-6xl mx-auto px-6 pt-2">
            <SetupProgressStrip />
          </div>

          {/* Main Content Area */}
          <main className="max-w-6xl mx-auto px-6 py-8">
            {children}
          </main>
        </div>
        </AppShell>
      </RoleProtectedRoute>
    </ProtectedRoute>
  );
}
