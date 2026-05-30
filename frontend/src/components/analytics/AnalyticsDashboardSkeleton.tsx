'use client';

import { ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome';
import { SkeletonBase } from '@/components/ui/skeletons/SkeletonBase';
import { cn } from '@/lib/utils';

function PanelSkeleton({ tall = false }: { tall?: boolean }) {
  return (
    <div className={cn(ENTERPRISE_SURFACE_PANEL, 'flex flex-col px-5 pb-5 pt-5', tall ? 'min-h-[240px]' : 'min-h-[220px]')}>
      <div className="mb-4 flex items-start gap-3">
        <SkeletonBase width={32} height={32} className="rounded-lg" />
        <div className="flex-1 space-y-2">
          <SkeletonBase width="45%" height={14} />
          <SkeletonBase width="70%" height={11} />
        </div>
      </div>
      <SkeletonBase width="100%" height={tall ? 160 : 140} className="rounded-[8px]" />
    </div>
  );
}

export function AnalyticsDashboardSkeleton() {
  return (
    <div className="mt-6 space-y-4" aria-busy="true" aria-label="Loading analytics">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <PanelSkeleton />
        <PanelSkeleton />
        <PanelSkeleton />
        <PanelSkeleton />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <PanelSkeleton tall />
        <PanelSkeleton tall />
        <PanelSkeleton tall />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <PanelSkeleton tall />
        <PanelSkeleton tall />
        <PanelSkeleton tall />
      </div>
    </div>
  );
}
