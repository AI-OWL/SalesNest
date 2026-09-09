'use client';

import type { ReactNode } from 'react';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { HatchAdminShell } from '@/components/hatch/HatchAdminShell';
import { isOwnerRole } from '@/lib/auth/roles';
import { useAuthRole } from '@/lib/auth/useAuthRole';

/**
 * Company DNA is shared by admins and owners. Owners get HatchAdminShell so the
 * top-right branch switcher + selection gate apply (DNA stays unit-scoped).
 */
export default function CompanyDnaLayout({ children }: { children: ReactNode }) {
  const role = useAuthRole();

  return (
    <RoleProtectedRoute requiredRoles={['owner', 'admin']} fallbackPath="/home">
      {isOwnerRole(role) ? <HatchAdminShell>{children}</HatchAdminShell> : children}
    </RoleProtectedRoute>
  );
}
