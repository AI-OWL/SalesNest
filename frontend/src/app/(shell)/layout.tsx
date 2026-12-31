'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

/** Operator / learner routes share one AppShell so the sidebar stays mounted on client navigations. */
function pathUsesEnterpriseFrame(pathname: string): boolean {
  if (!pathname) return false;
  return (
    pathname === '/app' ||
    pathname.startsWith('/app/') ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname === '/home' ||
    pathname.startsWith('/home/') ||
    pathname.startsWith('/training') ||
    pathname.startsWith('/hatch/learn') ||
    pathname.startsWith('/practice') ||
    pathname.startsWith('/library') ||
    pathname.startsWith('/companydna') ||
    pathname.startsWith('/company-dna') ||
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/owner') ||
    pathname.startsWith('/workspace') ||
    pathname.startsWith('/analytics') ||
    pathname.startsWith('/team') ||
    pathname.startsWith('/lab') ||
    pathname.startsWith('/hatch/admin') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/billing') ||
    pathname.startsWith('/notifications') ||
    pathname.startsWith('/flock') ||
    pathname.startsWith('/open-house') ||
    pathname.startsWith('/profile') ||
    pathname.startsWith('/ops')
  );
}

function loadingLabelForPath(pathname: string): string {
  if (pathname.startsWith('/library')) return 'Loading courses';
  if (pathname.startsWith('/companydna') || pathname.startsWith('/company-dna')) {
    return 'Loading Company Information';
  }
  if (pathname.startsWith('/hatch/admin')) return 'Loading admin';
  if (pathname.startsWith('/dashboard') || pathname.startsWith('/workspace')) {
    return 'Loading command center';
  }
  if (pathname.startsWith('/training/history')) return 'Loading practice history';
  if (pathname.startsWith('/training')) return 'Loading practice hub';
  if (pathname.startsWith('/settings')) return 'Loading settings';
  if (pathname.startsWith('/billing')) return 'Loading billing';
  if (pathname.startsWith('/team')) return 'Loading team & rankings';
  if (pathname.startsWith('/analytics')) return 'Loading analytics';
  if (pathname.startsWith('/notifications')) return 'Loading notifications';
  if (pathname.startsWith('/flock')) return 'Loading Flock';
  if (pathname.startsWith('/open-house')) return 'Loading practice desk';
  if (pathname.startsWith('/profile')) return 'Loading profile';
  if (pathname.startsWith('/hatch/learn')) return 'Loading learning program';
  if (pathname.startsWith('/practice')) return 'Loading practice';
  if (pathname.startsWith('/home/programs')) return 'Loading your courses';
  if (pathname.startsWith('/owner')) return '';
  if (pathname.startsWith('/ops')) return 'Loading platform ops';
  return 'Loading your workspace';
}

/**
 * Keep a single AppShell mounted across auth gate transitions so sidebar /
 * query prefetch effects are not torn down when ProtectedRoute flips from
 * loading → authenticated.
 */
export default function AppShellLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '';
  const enterpriseFrame = pathUsesEnterpriseFrame(pathname);

  return (
    <AppShell enterpriseFrame={enterpriseFrame}>
      <ProtectedRoute
        loadingFallback={
          pathname.startsWith('/owner') ? null : (
            <RouteMorphLoading label={loadingLabelForPath(pathname)} variant="embedded" />
          )
        }
      >
        {children}
      </ProtectedRoute>
    </AppShell>
  );
}
