'use client';

import { lazy, Suspense, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { RepNextStepBanner } from '@/features/home/RepNextStepBanner';
import { RepOverviewKpiRow } from '@/features/home/RepOverviewKpiRow';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';

const RepMonthlyGoalCard = lazy(() =>
  import('@/features/home/RepMonthlyGoalCard').then((m) => ({ default: m.RepMonthlyGoalCard })),
);
const RepCoachingFocusCard = lazy(() =>
  import('@/features/home/RepCoachingFocusCard').then((m) => ({ default: m.RepCoachingFocusCard })),
);
const RepAssignmentsCard = lazy(() =>
  import('@/features/home/RepAssignmentsCard').then((m) => ({ default: m.RepAssignmentsCard })),
);

const EASE = [0.22, 1, 0.36, 1] as const;

function CardSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={className}
      aria-busy
      aria-label="Loading"
    >
      <div className="h-full min-h-[12rem] rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
        <div className="h-5 w-40 sn-sk rounded-md" />
        <div className="mt-4 h-8 w-2/3 sn-sk rounded-md" />
        <div className="mt-3 h-3 w-full sn-sk rounded-full" />
        <div className="mt-6 h-16 w-full sn-sk rounded-xl" />
      </div>
    </div>
  );
}

function Reveal({
  children,
  delay,
  className,
  label,
}: {
  children: ReactNode;
  delay: number;
  className?: string;
  label?: string;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.section
      aria-label={label}
      className={className}
      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reduceMotion
          ? { duration: 0 }
          : { type: 'spring', stiffness: 420, damping: 28, mass: 0.85, delay }
      }
    >
      {children}
    </motion.section>
  );
}

/** Rep overview — above-the-fold loads first; goal/coaching/assignments lazy-load below. */
export function RepOverviewBody({ header, dateRange }: { header: ReactNode; dateRange: AnalyticsDateRange }) {
  const reduceMotion = useReducedMotion();

  return (
    <div className="flex min-w-0 flex-col gap-6 pb-6">
      <div className="flex min-w-0 flex-col gap-4">
        {header}

        <RepNextStepBanner />

        <motion.div
          className="shrink-0"
          initial={reduceMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={
            reduceMotion
              ? { duration: 0 }
              : { duration: 0.32, ease: EASE, delay: 0.05 }
          }
        >
          <RepOverviewKpiRow dateRange={dateRange} />
        </motion.div>
      </div>

      <Reveal label="Monthly goal and coaching" className="min-w-0" delay={0.08}>
        <div className="grid min-w-0 grid-cols-1 items-stretch gap-4 lg:grid-cols-5">
          <Suspense
            fallback={<CardSkeleton className="flex min-h-0 min-w-0 lg:col-span-3" />}
          >
            <div className="flex min-w-0 lg:col-span-3">
              <RepMonthlyGoalCard className="h-full w-full" />
            </div>
          </Suspense>
          <Suspense
            fallback={<CardSkeleton className="flex min-h-0 min-w-0 lg:col-span-2" />}
          >
            <div className="flex min-w-0 lg:col-span-2">
              <RepCoachingFocusCard dateRange={dateRange} className="h-full w-full" />
            </div>
          </Suspense>
        </div>
      </Reveal>

      <Reveal label="Your assignments" className="min-w-0" delay={0.12}>
        <Suspense fallback={<CardSkeleton className="min-h-[12rem]" />}>
          <RepAssignmentsCard />
        </Suspense>
      </Reveal>
    </div>
  );
}
