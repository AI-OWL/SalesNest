import { RouteMorphLoading } from '@/components/ui/route-morph-loading'

/** Shared loading for `/sessions` — unified morph loading. */
export function SessionsRouteSkeleton() {
  return <RouteMorphLoading label="Loading sessions" />
}
