'use client';

import { BillingWorkspace } from '@/features/billing/BillingWorkspace';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';

export default function BillingPage() {
  return (
    <HatchLearnDashboardShell>
      <BillingWorkspace />
    </HatchLearnDashboardShell>
  );
}
