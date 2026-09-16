'use client';

import { ReactNode } from 'react';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { HatchAdminShell } from '@/components/hatch/HatchAdminShell';

export default function HatchOwnerLayout({ children }: { children: ReactNode }) {
  return (
    <RoleProtectedRoute requiredRoles={['owner', 'admin']} fallbackPath="/home">
      <HatchAdminShell>{children}</HatchAdminShell>
    </RoleProtectedRoute>
  );
}
