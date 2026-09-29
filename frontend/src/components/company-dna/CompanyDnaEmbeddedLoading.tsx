'use client'

import { RouteMorphLoading } from '@/components/ui/route-morph-loading'

/**
 * Same loading treatment as {@link InAppRouteLoading} / analytics, without wrapping
 * {@link AppShell} again — workspace `(layout)` already provides the shell.
 */
export function CompanyDnaEmbeddedLoading() {
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]">
      <RouteMorphLoading label="Loading Company Information" variant="embedded" />
    </div>
  )
}
