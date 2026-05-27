'use client'

import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'

/**
 * Operator / Hatch / Library routes share one AppShell so the sidebar does not remount
 * on client navigations between these segments (Next only preserves layouts along one branch).
 */
function pathUsesEnterpriseFrame(pathname: string): boolean {
  if (!pathname) return false
  return (
    pathname.startsWith('/library') ||
    pathname.startsWith('/companydna') ||
    pathname.startsWith('/company-dna') ||
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/workspace') ||
    pathname.startsWith('/analytics') ||
    pathname.startsWith('/team') ||
    pathname.startsWith('/lab') ||
    /** Align with standalone enterprise pages (e.g. `/analytics`) — same tokens. */
    pathname.startsWith('/hatch/admin')
  )
}

export default function WorkspaceShellLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? ''
  const enterpriseFrame = pathUsesEnterpriseFrame(pathname)

  return (
    <ProtectedRoute
      loadingFallback={
        <AppShell enterpriseFrame={enterpriseFrame}>
          <RouteMorphLoading variant="embedded" label="Loading workspace" />
        </AppShell>
      }
    >
      <AppShell enterpriseFrame={enterpriseFrame}>{children}</AppShell>
    </ProtectedRoute>
  )
}
