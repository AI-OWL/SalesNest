import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { RepMyProgressPageSkeleton } from '@/components/layout/rep-route-skeletons';

export default function RepMyProgressLoading() {
  return (
    <HatchLearnDashboardShell>
      <RepMyProgressPageSkeleton />
    </HatchLearnDashboardShell>
  );
}
