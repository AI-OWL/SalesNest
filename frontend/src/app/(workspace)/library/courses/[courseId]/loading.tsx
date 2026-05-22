import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'

export default function LibraryCourseDetailLoading() {
  return (
    <HatchLearnDashboardShell innerClassName="!px-10 pb-16">
      <RouteMorphLoading label="Loading course details" variant="embedded" />
    </HatchLearnDashboardShell>
  )
}
