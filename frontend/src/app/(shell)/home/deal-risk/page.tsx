'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { CoachingHeader } from '@/features/call-review/ui';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { DealRiskBrief } from '@/features/call-review/DealRiskBrief';

function Brief() {
  const filter = useSearchParams().get('filter');
  return <DealRiskBrief key={filter ?? 'all'} initialFilter={filter} />;
}

export default function DealRiskPage() {
  return (
    <RoleProtectedRoute requiredRoles={['admin']}>
      <HatchLearnDashboardShell innerClassName="px-4 sm:px-7">
        <div className="sn-coaching w-full">
          <CoachingHeader
            title="Deal Risk Brief"
            info="Open deals from the last 30 days of customer calls, with what to do next and a warmup before the follow up."
          />
          <Suspense fallback={<RouteMorphLoading label="Loading deals" variant="embedded" />}>
            <Brief />
          </Suspense>
        </div>
      </HatchLearnDashboardShell>
    </RoleProtectedRoute>
  );
}
