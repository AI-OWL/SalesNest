'use client';

import { A_VIEW_STACK } from '@/components/analytics/analyticsUi';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { SkeletonBase } from '@/components/ui/skeletons/SkeletonBase';
import { cn } from '@/lib/utils';

/** Matches WorkspaceKpiStatisticCard so the row does not resize when data lands. */
function KpiSkeleton() {
  return (
    <div className={cn(ENTERPRISE_SURFACE_STATIC, 'flex min-h-[156px] flex-col justify-between p-5')}>
      <div className="flex items-start justify-between gap-3">
        <SkeletonBase width="60%" height={13} />
        <SkeletonBase width={36} height={36} className="rounded-xl" />
      </div>
      <SkeletonBase width={72} height={34} />
      <SkeletonBase width="80%" height={12} />
    </div>
  );
}

function CourseTileSkeleton() {
  return (
    <div className={cn(ENTERPRISE_SURFACE_STATIC, 'flex flex-col gap-4 p-5')}>
      <div className="flex items-start gap-3">
        <SkeletonBase width={36} height={36} className="rounded-xl" />
        <SkeletonBase width="70%" height={14} />
      </div>
      <SkeletonBase width={96} height={26} />
      <SkeletonBase width="100%" height={6} className="rounded-full" />
      <div className="flex gap-1.5">
        {Array.from({ length: 3 }, (_, i) => (
          <SkeletonBase key={i} width={64} height={24} className="rounded-full" />
        ))}
      </div>
    </div>
  );
}

/** Panel header band shared by the standup list panels. */
function PanelHeaderSkeleton() {
  return (
    <div className="flex items-start gap-3 border-b border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-5 py-4 sm:px-6">
      <SkeletonBase width={36} height={36} className="rounded-xl" />
      <div className="flex-1 space-y-2">
        <SkeletonBase width="34%" height={15} />
        <SkeletonBase width="56%" height={12} />
      </div>
      <SkeletonBase width={32} height={22} className="rounded-full" />
    </div>
  );
}

function RowSkeleton() {
  return (
    <div className="flex items-center gap-3 border-b border-[color:var(--line2)] px-5 py-4 last:border-b-0 sm:px-6">
      <div className="flex-1 space-y-2">
        <SkeletonBase width="28%" height={13} />
        <SkeletonBase width="62%" height={11} />
      </div>
      <SkeletonBase width={52} height={12} />
    </div>
  );
}

export function AnalyticsDashboardSkeleton() {
  return (
    <div className={A_VIEW_STACK} aria-busy="true" aria-label="Loading analytics">
      <section>
        <div className="mb-3 flex items-center justify-between gap-4">
          <SkeletonBase width={96} height={15} />
          <SkeletonBase width="26%" height={11} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
          {Array.from({ length: 5 }, (_, i) => (
            <KpiSkeleton key={i} />
          ))}
        </div>
      </section>

      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden')}>
        <PanelHeaderSkeleton />
        {Array.from({ length: 3 }, (_, i) => (
          <RowSkeleton key={i} />
        ))}
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between gap-4">
          <SkeletonBase width={88} height={15} />
          <SkeletonBase width="30%" height={11} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <KpiSkeleton key={i} />
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {Array.from({ length: 2 }, (_, i) => (
          <section key={i} className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6')}>
            <div className="flex items-start gap-3">
              <SkeletonBase width={36} height={36} className="rounded-xl" />
              <div className="flex-1 space-y-2">
                <SkeletonBase width="40%" height={15} />
                <SkeletonBase width="70%" height={13} />
              </div>
            </div>
            <SkeletonBase width="100%" height={180} className="mt-5 rounded-[10px]" />
          </section>
        ))}
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between gap-4">
          <SkeletonBase width={168} height={15} />
          <SkeletonBase width="24%" height={11} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <CourseTileSkeleton key={i} />
          ))}
        </div>
      </section>
    </div>
  );
}
