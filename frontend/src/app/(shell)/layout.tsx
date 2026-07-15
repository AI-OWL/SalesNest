'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { RepLoadingBanner } from '@/components/layout/RepLoadingBanner';
import { RepRouteSkeleton } from '@/components/layout/rep-route-skeletons';

/** Operator / learner routes share one AppShell so the sidebar stays mounted on client navigations. */
function pathUsesEnterpriseFrame(pathname: string): boolean {
  if (!pathname) return false;
  return (
    pathname === '/home' ||
    pathname.startsWith('/home/') ||
    pathname.startsWith('/training') ||
    pathname.startsWith('/hatch/learn') ||
    pathname.startsWith('/library') ||
    pathname.startsWith('/companydna') ||
    pathname.startsWith('/company-dna') ||
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/workspace') ||
    pathname.startsWith('/analytics') ||
    pathname.startsWith('/team') ||
    pathname.startsWith('/lab') ||
    pathname.startsWith('/hatch/admin') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/notifications') ||
    pathname.startsWith('/profile')
  );
}

export default function AppShellLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '';
  const enterpriseFrame = pathUsesEnterpriseFrame(pathname);

  return (
    <ProtectedRoute
      loadingFallback={
        <AppShell enterpriseFrame={enterpriseFrame}>
          <div className="min-h-0 flex-1 bg-[color:var(--bg)] px-6 py-6 sm:px-10 sm:py-7" aria-busy="true" aria-label="Loading workspace">
            <RepLoadingBanner context="home" label="Loading your workspace" />
            <div className="mt-6">
              <RepRouteSkeleton variant="home" />
            </div>
          </div>
        </AppShell>
      }
    >
      <AppShell enterpriseFrame={enterpriseFrame}>{children}</AppShell>
    </ProtectedRoute>
  );
}
