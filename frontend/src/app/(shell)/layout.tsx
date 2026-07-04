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
          <RouteMorphLoading variant="embedded" label="Loading workspace" />
        </AppShell>
      }
    >
      <AppShell enterpriseFrame={enterpriseFrame}>{children}</AppShell>
    </ProtectedRoute>
  );
}
