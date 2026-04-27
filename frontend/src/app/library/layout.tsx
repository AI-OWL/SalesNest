'use client';

import type { ReactNode } from 'react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { AppShell } from '@/components/layout';
import '@/features/module-library/module-library.css';

/** Module library + training content admin surface (owner / admin / manager). */
export default function LibraryLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute>
      <RoleProtectedRoute requiredRoles={['owner', 'admin', 'manager']} fallbackPath="/home">
        <AppShell enterpriseFrame>{children}</AppShell>
      </RoleProtectedRoute>
    </ProtectedRoute>
  );
}
