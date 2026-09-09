'use client';

import type { ReactNode } from 'react';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { HatchAdminShell } from '@/components/hatch/HatchAdminShell';
import { isOwnerRole } from '@/lib/auth/roles';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import '@/features/module-library/module-library.css';

export default function LibraryLayout({ children }: { children: ReactNode }) {
  const role = useAuthRole();

  return (
    <RoleProtectedRoute requiredRoles={['owner', 'admin', 'salesrep']} fallbackPath="/home">
      {isOwnerRole(role) ? <HatchAdminShell>{children}</HatchAdminShell> : children}
    </RoleProtectedRoute>
  );
}
