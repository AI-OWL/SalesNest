'use client';

import { type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { HatchAdminShell } from '@/components/hatch/HatchAdminShell';

/**
 * Owner routes use HatchAdminShell for portfolio pages.
 * Branch gate (`/owner/locations*`) is full-bleed without that chrome —
 * AppShell already hides the sidenav for those paths.
 */
export default function OwnerLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '';
  const isBranchGate =
    pathname === '/owner/locations' || pathname.startsWith('/owner/locations/');

  return (
    <RoleProtectedRoute requiredRoles={['owner']} fallbackPath="/dashboard">
      {isBranchGate ? children : <HatchAdminShell>{children}</HatchAdminShell>}
    </RoleProtectedRoute>
  );
}
