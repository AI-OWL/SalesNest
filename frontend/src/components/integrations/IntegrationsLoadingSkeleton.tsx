'use client'

import { RouteMorphLoading } from '@/components/ui/route-morph-loading'

export type IntegrationsLoadingSkeletonProps = {
  /** When true, use embedded morph (inside page shell). */
  embedded?: boolean
}

/** Simple in-shell loader — morph spinner, not layout skeleton chrome. */
export function IntegrationsLoadingSkeleton({ embedded = false }: IntegrationsLoadingSkeletonProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading integrations"
      className={embedded ? 'flex min-h-0 flex-1 flex-col' : undefined}
    >
      <RouteMorphLoading label="Loading integrations" variant="embedded" />
    </div>
  )
}
