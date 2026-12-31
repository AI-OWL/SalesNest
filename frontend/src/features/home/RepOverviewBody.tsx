'use client';

import { lazy, Suspense, type ReactNode } from 'react';
import { ScrollPop } from '@/components/ui/scroll-pop';
import { DailyDigestCard } from '@/features/digests/DailyDigestCard';
import { RepNextStepBanner } from '@/features/home/RepNextStepBanner';
import { RepOverviewKpiRow } from '@/features/home/RepOverviewKpiRow';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';

const RepMonthlyGoalCard = lazy(() =>
  import('@/features/home/RepMonthlyGoalCard').then((m) => ({ default: m.RepMonthlyGoalCard })),
);
const RepCoachingFocusCard = lazy(() =>
  import('@/features/home/RepCoachingFocusCard').then((m) => ({ default: m.RepCoachingFocusCard })),
);
const RepSkillFocusCard = lazy(() =>
  import('@/features/home/RepSkillFocusCard').then((m) => ({ default: m.RepSkillFocusCard })),
);
const RepAssignmentsCard = lazy(() =>
  import('@/features/home/RepAssignmentsCard').then((m) => ({ default: m.RepAssignmentsCard })),
);

function CardSkeleton({ className }: { className?: string }) {
  return (
    <div className={className} aria-busy aria-label="Loading">
      <div className="h-full min-h-[12rem] rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
        <div className="h-5 w-40 sn-sk rounded-md" />
        <div className="mt-4 h-8 w-2/3 sn-sk rounded-md" />
        <div className="mt-3 h-3 w-full sn-sk rounded-full" />
        <div className="mt-6 h-16 w-full sn-sk rounded-xl" />
      </div>
    </div>
  );
}

/** Rep overview — same vertical rhythm as admin: header → CTA → KPIs → coaching pair → revenue → list. */
export function RepOverviewBody({ header, dateRange }: { header: ReactNode; dateRange: AnalyticsDateRange }) {
  return (
    <div className="flex min-w-0 flex-col gap-5 pb-6">
      {header}

      <RepNextStepBanner />

      <RepOverviewKpiRow />

      <DailyDigestCard />

      <div className="grid min-w-0 grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
        <ScrollPop delayMs={0} className="flex min-h-0 min-w-0 flex-col">
          <Suspense fallback={<CardSkeleton className="flex min-h-0 min-w-0 flex-1" />}>
            <RepCoachingFocusCard dateRange={dateRange} className="h-full" />
          </Suspense>
        </ScrollPop>
        <ScrollPop delayMs={60} className="flex min-h-0 min-w-0 flex-col">
          <Suspense fallback={<CardSkeleton className="flex min-h-0 min-w-0 flex-1" />}>
            <RepSkillFocusCard dateRange={dateRange} className="h-full" />
          </Suspense>
        </ScrollPop>
      </div>

      <ScrollPop delayMs={80}>
        <Suspense fallback={<CardSkeleton className="min-h-[12rem]" />}>
          <RepMonthlyGoalCard />
        </Suspense>
      </ScrollPop>

      <ScrollPop delayMs={100}>
        <section aria-label="Your assignments" className="min-w-0">
          <Suspense fallback={<CardSkeleton className="min-h-[12rem]" />}>
            <RepAssignmentsCard />
          </Suspense>
        </section>
      </ScrollPop>
    </div>
  );
}
