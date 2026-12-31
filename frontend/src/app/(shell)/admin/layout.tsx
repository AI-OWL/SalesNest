'use client';

import { Suspense, type ReactNode } from 'react';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <RoleProtectedRoute requiredRoles={['admin', 'owner']} fallbackPath="/home">
      <Suspense fallback={null}>{children}</Suspense>
    </RoleProtectedRoute>
  );
}
