'use client'

import { RouteMorphLoading } from '@/components/ui/route-morph-loading'

/**
 * Same loading treatment as route waits: top progress bar only, blank content.
 * Prefer this over skeletons so page paint happens in one shot after the bar.
 */
export function CompanyDnaEmbeddedLoading() {
  return <RouteMorphLoading label="Loading Company DNA" />
}
