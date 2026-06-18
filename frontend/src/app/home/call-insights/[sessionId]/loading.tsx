import { RouteMorphLoading } from '@/components/ui/route-morph-loading'

export default function CallInsightDetailLoading() {
  return (
    <>
      <span className="sr-only">Loading call insight review</span>
      <RouteMorphLoading label="Loading insights" variant="embedded" />
    </>
  )
}
