'use client';

import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { RepMyProgressView } from '@/features/analytics/rep/RepMyProgressView';

export default function RepMyProgressPage() {
  return (
    <HatchLearnDashboardShell>
      <RepMyProgressView />
    </HatchLearnDashboardShell>
  );
}
