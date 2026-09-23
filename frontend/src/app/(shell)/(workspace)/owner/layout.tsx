'use client';

import { type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { PlatformAdminWorkspaceRedirect } from '@/components/auth/PlatformAdminWorkspaceRedirect';
import { HatchAdminShell } from '@/components/hatch/HatchAdminShell';

/**
 * Owner routes use HatchAdminShell for portfolio pages.
 * Location setup (`/owner/locations/setup`) is full-bleed without that chrome —
 * AppShell already hides the sidenav for those paths.
 */
export default function OwnerLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '';
  const isLocationSetup = pathname.startsWith('/owner/locations/setup');

  return (
    <RoleProtectedRoute requiredRoles={['owner']} fallbackPath="/dashboard">
      <PlatformAdminWorkspaceRedirect />
      {isLocationSetup ? children : <HatchAdminShell>{children}</HatchAdminShell>}
    </RoleProtectedRoute>
  );
}
