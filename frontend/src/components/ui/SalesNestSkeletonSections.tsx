'use client';

import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { HATCH_METRIC_KPI_TILE_CLASS } from '@/components/hatch/hatchUiTokens';
import { SkBar, SkCard, SkCircle, SkRect, SkText, LoadingStatus, SnLoadingBar } from '@/components/ui/SalesNestSkeleton';

const shellBorder = '1px solid var(--border-1)';
const shellBg = 'var(--bg-1)';
const rowBorder = '1px solid var(--border-1)';

export function SkPageHeader() {
  return (
    <div className="mb-5">
      <SkText width={72} height={10} borderRadius={4} className="mb-2" />
      <SkText width={280} height={26} borderRadius={6} className="mb-1.5" />
      <SkText width="min(100%, 320px)" height={12} borderRadius={4} />
    </div>
  );
}

export function SkMetricStrip() {
  return (
    <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className={cn(HATCH_METRIC_KPI_TILE_CLASS, 'min-h-[148px]')}>
          <div className="flex items-start justify-between gap-3">
            <SkRect width={40} height={40} borderRadius={10} />
            <SkRect width={72} height={22} borderRadius={999} />
          </div>
          <SkText width={120} height={10} borderRadius={4} className="mt-4" />
          <SkText width={48} height={28} borderRadius={6} className="mt-2" />
          <SkText width="100%" height={12} borderRadius={4} className="mt-2" />
        </div>
      ))}
    </div>
  );
}

export function SkPathCards() {
  return (
    <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="rounded-[13px] border p-5"
          style={{ background: shellBg, border: shellBorder }}
        >
          <SkText width={88} height={9} borderRadius={4} className="mb-2.5" />
          <SkRect width={34} height={34} borderRadius={8} className="mb-3" />
          <SkText width={200} height={15} borderRadius={5} className="mb-2" />
          <SkText width="100%" height={10} borderRadius={4} className="mb-1" />
          <SkText width="75%" height={10} borderRadius={4} className="mb-3.5" />
          <SkText width={120} height={11} borderRadius={4} />
        </div>
      ))}
    </div>
  );
}

export function SkChartRow() {
  return (
    <div className="mb-5 grid grid-cols-1 gap-3 lg:grid-cols-2">
      {[0, 1].map((panel) => (
        <div
          key={panel}
          className="rounded-[13px] border p-5"
          style={{ background: shellBg, border: shellBorder }}
        >
          <SkText width={140} height={14} borderRadius={5} className="mb-1" />
          <SkText width={200} height={10} borderRadius={4} className="mb-4" />
          {panel === 0 ? (
            <div className="flex h-[120px] items-end gap-1.5">
              {[40, 70, 55, 90, 100, 65, 80].map((h, i) => (
                <div key={i} className="sn-sk flex-1 rounded-t" style={{ height: `${h}%`, minHeight: 24 }} />
              ))}
            </div>
          ) : (
            <SkRect width="100%" height={120} borderRadius={8} />
          )}
        </div>
      ))}
    </div>
  );
}

export function SkSkillRow() {
  return (
    <div className="mb-5 grid grid-cols-1 gap-3 lg:grid-cols-2">
      <div className="overflow-hidden rounded-[13px] border" style={{ background: shellBg, border: shellBorder }}>
        <div className="border-b px-4 py-3.5" style={{ borderColor: 'var(--border-1)' }}>
          <SkText width={160} height={14} borderRadius={5} className="mb-1" />
          <SkText width={220} height={10} borderRadius={4} />
        </div>
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="flex items-center gap-3 border-b px-4 py-2.5 last:border-b-0"
            style={{ borderColor: 'var(--border-1)' }}
          >
            <SkCircle size={28} />
            <SkText className="min-w-0 flex-1" height={12} borderRadius={4} />
            <SkBar width={70} height={4} />
            <SkBar width={70} height={4} />
            <SkBar width={70} height={4} />
          </div>
        ))}
      </div>
      <div className="rounded-[13px] border p-5" style={{ background: shellBg, border: shellBorder }}>
        <SkText width={160} height={14} borderRadius={5} className="mb-1" />
        <SkText width={200} height={10} borderRadius={4} className="mb-3.5" />
        <div className="mb-4 flex justify-center">
          <div className="sn-sk h-[170px] w-[170px] rounded-full opacity-60" />
        </div>
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="flex items-center gap-2.5 border-b py-2 last:border-b-0"
            style={{ borderColor: 'var(--border-1)' }}
          >
            <SkCircle size={22} />
            <SkCircle size={26} />
            <SkText className="min-w-0 flex-1" height={12} borderRadius={4} />
            <SkText width={28} height={14} borderRadius={4} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function SkIntelFeed() {
  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="rounded-r-[10px] border border-l-[3px] border-l-[var(--border-2)] p-3.5 pl-3"
          style={{
            background: 'var(--bg-2)',
            borderTop: rowBorder,
            borderRight: rowBorder,
            borderBottom: rowBorder,
          }}
        >
          <SkRect width={26} height={26} borderRadius={6} className="mb-2" />
          <SkText width={140} height={13} borderRadius={4} className="mb-1.5" />
          <SkText width="100%" height={10} borderRadius={4} className="mb-1" />
          <SkText width="70%" height={10} borderRadius={4} className="mb-2" />
          <SkText width={72} height={9} borderRadius={4} />
        </div>
      ))}
    </div>
  );
}

export function SkSetupBanner() {
  return (
    <div
      className="mb-5 flex min-h-[44px] flex-wrap items-center gap-3 rounded-[10px] border px-3 py-2.5 sm:px-4"
      style={{ background: 'var(--bg-2)', borderColor: 'var(--border-2)' }}
    >
      <SkCircle size={16} />
      <div className="min-w-0 flex-1 space-y-1">
        <SkText width={200} height={12} borderRadius={4} />
        <SkText width={280} height={10} borderRadius={4} />
      </div>
      <SkBar width={120} height={3} />
      <SkRect width={120} height={28} borderRadius={7} />
    </div>
  );
}

export function SkTable({ rows = 5, showFilter = true }: { rows?: number; showFilter?: boolean }) {
  return (
    <div className="mb-5 overflow-hidden rounded-[13px] border" style={{ background: shellBg, border: shellBorder }}>
      <div
        className="flex items-center justify-between gap-3 border-b px-4 py-3.5"
        style={{ borderColor: 'var(--border-1)' }}
      >
        <SkText width={160} height={15} borderRadius={5} />
        <SkRect width={96} height={28} borderRadius={7} />
      </div>
      {showFilter ? (
        <div className="flex flex-wrap gap-2 border-b px-4 py-2.5" style={{ borderColor: 'var(--border-1)' }}>
          {[80, 65, 90, 55, 75].map((w, i) => (
            <SkRect key={i} width={w} height={26} borderRadius={6} />
          ))}
        </div>
      ) : null}
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex items-center gap-3 border-b px-4 py-3 last:border-b-0"
          style={{ borderColor: 'var(--border-1)' }}
        >
          <SkCircle size={30} />
          <div className="min-w-0 flex-1 space-y-1">
            <SkText width={`${Math.min(220, 130 + i * 12)}px`} height={13} borderRadius={4} />
            <SkText width={`${Math.min(180, 80 + i * 8)}px`} height={10} borderRadius={4} />
          </div>
          <SkRect width={64} height={22} borderRadius={99} />
          <SkBar width={48} height={4} />
          <SkText width={36} height={14} borderRadius={4} />
        </div>
      ))}
    </div>
  );
}

/** Inner layout only (use inside Hatch chrome; avoids double top bar with route `loading.tsx`). */
export function CommandCenterRouteSkeletonContent() {
  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-[18px] px-4 pb-2 pt-2 sm:px-6 lg:px-8">
      <SkPageHeader />
      <LoadingStatus page="Command Center" detail="fetching team metrics, pulse alerts, and skill data" />
      <SkSetupBanner />
      <SkMetricStrip />
      <SkPathCards />
      <SkChartRow />
      <SkSkillRow />
      <SkIntelFeed />
    </div>
  );
}

/** Full route loading: top progress bar + command center skeleton */
export function CommandCenterRouteSkeleton() {
  return (
    <>
      <SnLoadingBar />
      <CommandCenterRouteSkeletonContent />
    </>
  );
}

/**
 * Lightweight route transition — top sweep + centered spinner. Avoids dashboard-style chrome
 * when navigating from marketing/auth into the app (or between public routes).
 */
export function SalesNestMinimalRouteLoading() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SnLoadingBar fullWidth />
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-12">
        <Loader2 className="h-8 w-8 shrink-0 animate-spin text-muted-foreground" aria-hidden />
        <span className="sr-only">Loading</span>
      </div>
    </div>
  );
}

/**
 * Route transition shell for `loading.tsx`.
 * - `variant="minimal"` (default): spinner only — use for most routes.
 * - `variant="workspace"`: metric strip + table — reserve for true dashboard first paint (e.g. `/home`).
 */
export function SalesNestGenericRouteSkeleton({
  page,
  detail,
  maxWidthClassName = 'max-w-[1200px]',
  variant = 'minimal',
}: {
  page: string;
  detail: string;
  maxWidthClassName?: string;
  variant?: 'minimal' | 'workspace';
}) {
  if (variant === 'minimal') {
    return (
      <>
        <span className="sr-only">
          Loading {page} — {detail}
        </span>
        <SalesNestMinimalRouteLoading />
      </>
    );
  }

  return (
    <>
      <SnLoadingBar />
      <div className={cn('mx-auto flex w-full flex-col gap-[18px] px-4 py-6 sm:px-6 lg:px-8', maxWidthClassName)}>
        <SkPageHeader />
        <LoadingStatus page={page} detail={detail} />
        <SkMetricStrip />
        <SkTable rows={5} showFilter />
      </div>
    </>
  );
}
