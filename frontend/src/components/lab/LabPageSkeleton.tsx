'use client';

import { cn } from '@/lib/utils';

function SkBlock({ className }: { className?: string }) {
  return <div className={cn('sn-sk rounded-[11px]', className)} aria-hidden />;
}

export function LabPageSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-4 pb-8 pt-4 md:px-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2">
          <SkBlock className="h-2.5 w-16" />
          <SkBlock className="h-8 w-64 max-w-full" />
          <SkBlock className="h-3 w-full max-w-md" />
        </div>
        <div className="flex gap-2">
          <SkBlock className="h-10 w-24" />
          <SkBlock className="h-10 w-32" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <SkBlock key={i} className="h-[88px] w-full" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <SkBlock key={i} className="min-h-[180px] w-full rounded-[14px]" />
        ))}
      </div>
      <SkBlock className="h-[280px] w-full rounded-[13px]" />
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-[3fr_2fr]">
        <SkBlock className="min-h-[220px] w-full rounded-[13px]" />
        <SkBlock className="min-h-[220px] w-full rounded-[13px]" />
      </div>
    </div>
  );
}
