'use client';

import { ReactNode } from 'react';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { HatchAdminShell } from '@/components/hatch/HatchAdminShell';

interface HatchAdminLayoutProps {
  children: ReactNode;
}

export default function HatchAdminLayout({ children }: HatchAdminLayoutProps) {
  return (
    <RoleProtectedRoute requiredRoles={['owner', 'admin']} fallbackPath="/home">
      <HatchAdminShell>{children}</HatchAdminShell>
    </RoleProtectedRoute>
  );
}
