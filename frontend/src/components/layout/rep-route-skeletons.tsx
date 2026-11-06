import { Skeleton } from '@/components/ui/skeleton';
import { SkeletonLeaderboard } from '@/components/ui/skeletons/SkeletonLeaderboard';
import { cn } from '@/lib/utils';
import type { LoadingContext } from '@/lib/copy/loadingCopy';
import {
  REP_HOME_PAGE_COLUMN,
  REP_HOME_PAGE_HEADER,
} from '@/features/home/repHomePageChrome';

export type RepRouteSkeletonVariant = LoadingContext;

function RepPageHeaderSkeleton() {
  return (
    <header className={cn(REP_HOME_PAGE_HEADER, 'sm:items-end')}>
      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-[min(100%,16rem)]" />
        <Skeleton className="h-4 w-[min(100%,24rem)]" />
      </div>
      <div className="flex w-full shrink-0 flex-wrap gap-2 sm:w-auto">
        <Skeleton className="h-9 w-20 rounded-lg" />
        <Skeleton className="h-9 w-24 rounded-lg" />
      </div>
    </header>
  );
}

function RepCourseMapSkeleton() {
  return (
    <section className="space-y-6" aria-hidden>
      <div className="space-y-3">
        <Skeleton className="h-7 w-[min(100%,18rem)]" />
        <div className="flex max-w-xl items-center gap-3">
          <Skeleton className="h-1.5 min-w-0 flex-1 rounded-full" />
          <Skeleton className="h-4 w-10" />
          <Skeleton className="h-4 w-28" />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="space-y-3 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4 shadow-[0_10px_30px_-24px_rgba(0,0,0,0.9)]"
          >
            <Skeleton className="h-28 w-full rounded-xl" />
            <Skeleton className="h-4 w-[70%]" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-8 w-24 rounded-lg" />
          </div>
        ))}
      </div>
    </section>
  );
}

export function RepCourseMapSectionSkeleton() {
  return <RepCourseMapSkeleton />;
}

export function RepHomePageSkeleton() {
  return (
    <div className={cn(REP_HOME_PAGE_COLUMN, 'pb-16 pt-2')}>
      <RepPageHeaderSkeleton />
      <RepCourseMapSkeleton />
    </div>
  );
}

function RepKpiRowSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="space-y-4 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="size-9 rounded-xl" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-9 w-16" />
            <Skeleton className="h-6 w-28 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

function RepProgramCardSkeleton() {
  return (
    <div className="space-y-3 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-5 shadow-[0_10px_30px_-24px_rgba(0,0,0,0.9)]">
      <Skeleton className="h-5 w-20 rounded-full" />
      <Skeleton className="h-7 w-[82%]" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-[72%]" />
      <div className="flex items-center justify-between gap-3 pt-1">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-9 w-28 rounded-lg" />
      </div>
    </div>
  );
}

export function RepProgramsPageSkeleton() {
  return (
    <div className={cn(REP_HOME_PAGE_COLUMN, 'space-y-8 pb-16 pt-2')}>
      <div className="space-y-2">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-9 w-[min(100%,14rem)]" />
        <Skeleton className="h-4 w-[min(100%,30rem)]" />
      </div>
      <RepKpiRowSkeleton />
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-24 rounded-full" />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <RepProgramCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}

export function RepTrainingHubSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[min(100%,92rem)] space-y-8 px-10 pb-20 pt-7">
      <header className="space-y-2 border-b border-[color:var(--line2)] pb-7">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-4 w-[min(100%,20rem)]" />
      </header>
      <Skeleton className="h-12 w-full rounded-xl" />
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-28 rounded-full" />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="space-y-3 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-5"
          >
            <Skeleton className="h-5 w-[75%]" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-[85%]" />
            <Skeleton className="h-9 w-full rounded-xl" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function RepProfilePageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-6 py-8">
      <div className="flex items-center gap-4">
        <Skeleton className="size-16 rounded-full" />
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-56" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-2 rounded-xl border border-[color:var(--line2)] p-4">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-6 w-24" />
          </div>
        ))}
      </div>
      <div className="space-y-3 rounded-xl border border-[color:var(--line2)] p-5">
        <Skeleton className="h-5 w-32" />
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}

export function RepLeaderboardPageSkeleton() {
  return (
    <div className={cn(REP_HOME_PAGE_COLUMN, 'space-y-6 pb-16 pt-2')}>
      <div className="space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-4 w-[min(100%,22rem)]" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="space-y-2 rounded-xl border border-[color:var(--line2)] p-4 text-center">
            <Skeleton className="mx-auto size-12 rounded-full" />
            <Skeleton className="mx-auto h-4 w-24" />
            <Skeleton className="mx-auto h-6 w-16" />
          </div>
        ))}
      </div>
      <SkeletonLeaderboard rows={8} />
    </div>
  );
}

export function RepAnalyticsPageSkeleton() {
  return (
    <div className={cn(REP_HOME_PAGE_COLUMN, 'space-y-6 pb-16 pt-2')}>
      <div className="space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-40" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-3 rounded-xl border border-[color:var(--line2)] p-4">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-3 w-full" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-[color:var(--line2)] p-5">
          <Skeleton className="h-5 w-36" />
          <div className="flex h-[280px] items-end gap-2">
            {Array.from({ length: 12 }).map((_, i) => (
              <Skeleton
                key={i}
                className="w-full rounded-t-sm"
                style={{ height: `${Math.max(20, ((i * 17) % 80) + 20)}%` }}
              />
            ))}
          </div>
        </div>
        <div className="space-y-3 rounded-xl border border-[color:var(--line2)] p-5">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="mx-auto h-[250px] w-[250px] rounded-full" />
        </div>
      </div>
    </div>
  );
}

function MyProgressSkillTileSkeleton() {
  return (
    <div
      className="space-y-3 rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s3)] p-4 sm:p-5"
      aria-hidden
    >
      <Skeleton className="h-4 w-28" />
      <Skeleton className="h-9 w-20" />
      <Skeleton className="h-2 w-full rounded-full" />
    </div>
  );
}

/** Matches My Progress card stack + spacing (same rhythm as Course Progress loading). */
export function RepMyProgressPageSkeleton() {
  return (
    <div
      className="sn-dashboard-readable flex min-w-0 flex-col space-y-8 pb-24 pt-2"
      aria-busy
      aria-label="Loading My Progress"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-4 w-[min(100%,20rem)]" />
        </div>
        <Skeleton className="h-9 w-[11rem] rounded-lg" />
      </header>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <MyProgressSkillTileSkeleton key={i} />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
        <Skeleton className="h-[11rem] w-full rounded-[14px]" />
        <Skeleton className="h-[11rem] w-full rounded-[14px]" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
        <Skeleton className="h-64 w-full rounded-[14px]" />
        <Skeleton className="h-64 w-full rounded-[14px]" />
      </div>
      <Skeleton className="h-52 w-full rounded-[14px]" />
    </div>
  );
}

export function RepGenericPageSkeleton() {
  return (
    <div className={cn(REP_HOME_PAGE_COLUMN, 'space-y-8 pb-16 pt-2')}>
      <div className="space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-4 w-[min(100%,24rem)]" />
      </div>
      <RepKpiRowSkeleton count={3} />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-5">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-40 w-full rounded-xl" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-[80%]" />
        </div>
        <div className="space-y-3 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-5">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-40 w-full rounded-xl" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-[70%]" />
        </div>
      </div>
    </div>
  );
}

export function RepRouteSkeleton({ variant }: { variant: RepRouteSkeletonVariant }) {
  switch (variant) {
    case 'home':
      return <RepHomePageSkeleton />;
    case 'programs':
      return <RepProgramsPageSkeleton />;
    case 'training':
      return <RepTrainingHubSkeleton />;
    case 'profile':
      return <RepProfilePageSkeleton />;
    case 'leaderboard':
      return <RepLeaderboardPageSkeleton />;
    case 'analytics':
      return <RepAnalyticsPageSkeleton />;
    default:
      return <RepGenericPageSkeleton />;
  }
}
