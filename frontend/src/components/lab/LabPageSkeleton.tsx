'use client';

import { LoadingStatus, SnLoadingBar } from '@/components/ui/SalesNestSkeleton';
import { SkPageHeader, SkPathCards, SkMetricStrip, SkTable } from '@/components/ui/SalesNestSkeletonSections';

/** Lab route + client initial load — matches Command Center loading (bar + status + shimmer blocks). */
export function LabPageSkeleton() {
  return (
    <>
      <SnLoadingBar />
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-[18px] px-4 pb-10 pt-4 md:px-6">
        <SkPageHeader />
        <LoadingStatus page="The Lab" detail="loading modules, tracks, and workspace data" />
        <SkMetricStrip />
        <SkPathCards />
        <SkTable rows={5} showFilter />
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-[3fr_2fr]">
          <div className="min-h-[200px] rounded-[13px] border border-border bg-card/40 p-4 sm:p-5">
            <div className="sn-sk mb-3 h-4 w-40 rounded-md" aria-hidden />
            <div className="sn-sk mb-2 h-3 w-full max-w-md rounded" aria-hidden />
            <div className="sn-sk h-3 max-w-sm rounded" style={{ width: '75%' }} aria-hidden />
          </div>
          <div className="min-h-[200px] rounded-[13px] border border-border bg-card/40 p-4 sm:p-5">
            <div className="sn-sk mb-3 h-4 w-36 rounded-md" aria-hidden />
            <div className="sn-sk h-3 w-full max-w-xs rounded" aria-hidden />
          </div>
        </div>
      </div>
    </>
  );
}
