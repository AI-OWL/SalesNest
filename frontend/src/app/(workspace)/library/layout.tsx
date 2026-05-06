'use client';

import type { ReactNode } from 'react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { AppShell } from '@/components/layout';
import '@/features/module-library/module-library.css';

/** Library surface (role-aware: sales rep + admin roles). */
export default function LibraryLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute>
      <RoleProtectedRoute requiredRoles={['owner', 'admin', 'manager', 'salesrep']} fallbackPath="/home">
        <AppShell enterpriseFrame>{children}</AppShell>
      </RoleProtectedRoute>
    </ProtectedRoute>
  );
}
