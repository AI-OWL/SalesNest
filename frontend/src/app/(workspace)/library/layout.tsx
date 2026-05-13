'use client';

import type { ReactNode } from 'react';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import '@/features/module-library/module-library.css';

export default function LibraryLayout({ children }: { children: ReactNode }) {
  return (
    <RoleProtectedRoute requiredRoles={['owner', 'admin', 'manager', 'salesrep']} fallbackPath="/home">
      {children}
    </RoleProtectedRoute>
  );
}
