import type { ReactNode } from 'react'
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute'

export default function CompanyDnaLayout({ children }: { children: ReactNode }) {
  return (
    <RoleProtectedRoute requiredRoles={['admin']} fallbackPath="/home">
      {children}
    </RoleProtectedRoute>
  )
}
