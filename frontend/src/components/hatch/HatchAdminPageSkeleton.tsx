'use client';

import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { HATCH_STAT_CARD_CLASSNAME } from '@/components/hatch/hatchUiTokens';

const DASH_CALM_PANEL = cn(
  'relative z-0 overflow-hidden rounded-2xl border border-border/70 bg-card p-4 md:p-5 text-foreground shadow-sm',
  'dark:border-white/[0.08]',
);

const DASH_PANEL = cn(
  'relative z-0 overflow-hidden rounded-2xl border border-border/80 bg-card p-5 text-foreground shadow-sm md:p-6',
  'dark:border-white/[0.08] dark:shadow-[0_22px_56px_-32px_rgba(0,0,0,0.75)]',
);

/**
 * Route-level and dynamic-import loading UI — matches Hatch dashboard density so transitions feel seamless.
 */
export function HatchAdminPageSkeleton({ label = 'Loading' }: { label?: string }) {
  return (
    <HatchLeadLibraryPageChrome>
      <div className="space-y-6" aria-busy aria-label={label}>
        <div
          className="sn-skeleton-shimmer h-1 w-full max-w-[min(420px,88vw)] rounded-full opacity-90"
          style={{
            background:
              'linear-gradient(90deg, transparent, rgba(45, 212, 191, 0.55), transparent)',
          }}
        />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6">
          <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1 space-y-3">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-9 w-full max-w-md" />
            <Skeleton className="h-4 w-full max-w-xl" />
          </div>
          <Skeleton className="h-9 w-28 shrink-0 self-start rounded-full" />
        </div>
        <div className={cn(DASH_CALM_PANEL, 'space-y-4')}>
          <Skeleton className="h-4 w-2/3 max-w-sm" />
          <Skeleton className="h-2 w-full overflow-hidden rounded-full" />
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-8 w-32 rounded-lg" />
            <Skeleton className="h-8 w-36 rounded-lg" />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={cn('h-[148px] overflow-hidden rounded-2xl p-4', HATCH_STAT_CARD_CLASSNAME)}>
              <div className="space-y-3">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-8 w-16" />
                <Skeleton className="h-3 w-full" />
              </div>
            </div>
          ))}
        </div>
        <div className="grid gap-5 xl:grid-cols-2">
          <div className={cn(DASH_PANEL, 'h-[280px]')}>
            <Skeleton className="mb-4 h-5 w-40" />
            <Skeleton className="h-3 w-full max-w-xs" />
            <div className="mt-8 flex flex-col items-center gap-3 py-6">
              <Skeleton className="h-12 w-12 rounded-full" />
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-9 w-40 rounded-xl" />
            </div>
          </div>
          <div className={cn(DASH_PANEL, 'h-[280px]')}>
            <Skeleton className="mb-4 h-5 w-44" />
            <Skeleton className="h-3 w-full max-w-sm" />
            <div className="mt-8 space-y-3">
              <Skeleton className="h-14 w-full rounded-xl" />
              <Skeleton className="h-14 w-full rounded-xl" />
            </div>
          </div>
        </div>
        <div className={cn(DASH_PANEL)}>
          <Skeleton className="mb-4 h-5 w-36" />
          <div className="grid gap-3 sm:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-[72px] w-full rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    </HatchLeadLibraryPageChrome>
  );
}
