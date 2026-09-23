'use client';

import type { ReactNode } from 'react';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';

export default function PlatformOpsLayout({ children }: { children: ReactNode }) {
  return (
    <RoleProtectedRoute requiredRoles={['salesnest-admin']} fallbackPath="/home">
      {children}
    </RoleProtectedRoute>
  );
}
