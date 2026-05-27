import { RouteMorphLoading } from '@/components/ui/route-morph-loading'

/** Shared loading for `/team` — same morph animation as analytics routes. */
export function TeamRouteSkeleton() {
  return <RouteMorphLoading label="Loading team & rankings" variant="embedded" />
}
