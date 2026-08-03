'use client';

import { LoadingStatus, SkRect, SnLoadingBar } from '@/components/ui/SalesNestSkeleton';
import { SkPageHeader, SkTable } from '@/components/ui/SalesNestSkeletonSections';

/** Learn / placement routes , padded content column; same top bar + status as Command Center. */
export function HatchLearnPageSkeleton() {
  return (
    <>
      <SnLoadingBar />
      <div className="mx-auto w-full max-w-7xl space-y-8 px-4 py-8 sm:px-6" aria-busy aria-label="Loading">
        <SkPageHeader />
        <LoadingStatus page="Training" detail="loading your program and assignments" />
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <SkRect key={i} width="100%" height={144} borderRadius={16} />
          ))}
        </div>
        <SkRect width="100%" height={256} borderRadius={16} />
        <SkTable rows={4} showFilter={false} />
      </div>
    </>
  );
}

/** Setup wizard, style narrow column. */
export function HatchSetupPageSkeleton() {
  return (
    <>
      <SnLoadingBar />
      <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8 sm:px-6" aria-busy aria-label="Loading">
        <SkPageHeader />
        <LoadingStatus page="Setup" detail="loading your setup progress" />
        <SkRect width="100%" height={96} borderRadius={12} />
        <div className="space-y-4 rounded-2xl border border-border bg-card/30 p-6">
          <div className="sn-sk h-4 w-40 rounded-md" aria-hidden />
          <SkRect width="100%" height={44} borderRadius={8} />
          <SkRect width="100%" height={44} borderRadius={8} />
          <SkRect width="100%" height={96} borderRadius={8} />
        </div>
        <div className="flex justify-end gap-2">
          <SkRect width={96} height={40} borderRadius={10} />
          <SkRect width={128} height={40} borderRadius={10} />
        </div>
      </div>
    </>
  );
}
