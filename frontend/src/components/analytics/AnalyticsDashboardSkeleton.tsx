'use client';

import { ANALYTICS_SURFACE_PANEL } from '@/components/analytics/analyticsChrome';
import { SkeletonBase } from '@/components/ui/skeletons/SkeletonBase';
import { cn } from '@/lib/utils';

function PanelSkeleton({ tall = false }: { tall?: boolean }) {
  return (
    <div className={cn(ANALYTICS_SURFACE_PANEL, 'flex flex-col px-4 pb-4 pt-4', tall ? 'min-h-[240px]' : 'min-h-[200px]')}>
      <div className="mb-3 flex items-start gap-3">
        <SkeletonBase width={28} height={28} className="rounded-md" />
        <div className="flex-1 space-y-2">
          <SkeletonBase width="45%" height={13} />
          <SkeletonBase width="70%" height={11} />
        </div>
      </div>
      <SkeletonBase width="100%" height={tall ? 160 : 130} className="rounded-md" />
    </div>
  );
}

export function AnalyticsDashboardSkeleton() {
  return (
    <div className="mt-6 space-y-3" aria-busy="true" aria-label="Loading analytics">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <PanelSkeleton />
        <PanelSkeleton />
        <PanelSkeleton />
        <PanelSkeleton />
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <PanelSkeleton tall />
        <PanelSkeleton tall />
        <PanelSkeleton tall />
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <PanelSkeleton tall />
        <PanelSkeleton tall />
        <PanelSkeleton tall />
      </div>
    </div>
  );
}
