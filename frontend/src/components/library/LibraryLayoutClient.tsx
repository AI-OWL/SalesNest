'use client'

import type { ReactNode } from 'react'
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute'

/** Shell + auth live in `app/(workspace)/layout.tsx` — this segment only enforces library roles. */
export function LibraryLayoutClient({ children }: { children: ReactNode }) {
  return (
    <RoleProtectedRoute requiredRoles={['owner', 'admin', 'manager']} fallbackPath="/workspace">
      {children}
    </RoleProtectedRoute>
  )
}
