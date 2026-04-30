'use client'

import type { ReactNode } from 'react'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute'
import { AppShell } from '@/components/layout'

export function LibraryLayoutClient({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute>
      <RoleProtectedRoute requiredRoles={['owner', 'admin', 'manager']} fallbackPath="/workspace">
        <AppShell enterpriseFrame>{children}</AppShell>
      </RoleProtectedRoute>
    </ProtectedRoute>
  )
}
