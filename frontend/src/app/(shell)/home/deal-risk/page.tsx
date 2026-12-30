'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { RepPageHeader } from '@/components/layout/RepPageHeader';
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
        <div className="sn-dashboard-readable w-full">
          <RepPageHeader
            roleLabel="Sales Coaching"
            pageTitle="Deal Risk Brief"
            subtitle="Open deals from the last 30 days of customer calls, with what to do next and a warmup before the follow up."
          />
          <Suspense fallback={<RouteMorphLoading label="Loading deals" variant="embedded" />}>
            <Brief />
          </Suspense>
        </div>
      </HatchLearnDashboardShell>
    </RoleProtectedRoute>
  );
}
