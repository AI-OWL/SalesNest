'use client';

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { RecentNotificationsCard } from '@/components/notifications/RecentNotificationsCard';
import { FlockOverviewPanel } from '@/components/workspace/ops/FlockOverviewPanel';
import { useFlockOverviewData } from '@/components/workspace/ops/useFlockOverviewData';
import { RepAnalyticsKpiStrip } from '@/features/analytics/rep/RepAnalyticsKpiStrip';
import { RepImprovementChart } from '@/features/home/RepImprovementChart';
import { useRepPerformanceInputs } from '@/features/analytics/rep/useRepPerformanceInputs';
import { RepContinueLearningCard } from '@/features/home/RepContinueLearningCard';
import { RepRecentSessionsCard } from '@/features/home/RepPracticeInsightCards';
import { RepLastCallCoachingCard, RepThisWeekCard, useRepHomeSessionsQuery } from '@/features/home/RepGrowthCards';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { RepLeaderboardPreviewCard } from '@/features/home/RepOverviewSnapshotCards';
import { analyticsRangeMetricsCaption, type AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';

const EASE = [0.22, 1, 0.36, 1] as const;
function Reveal({ children, delay, className, label }: { children: ReactNode; delay: number; className?: string; label?: string }) {
  return (
    <motion.section
      aria-label={label}
      className={className}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: EASE, delay }}
    >
      {children}
    </motion.section>
  );
}

/** Rep overview — same section order and rhythm as the admin workspace overview, scoped to the signed-in rep. */
export function RepOverviewBody({ header, dateRange }: { header: ReactNode; dateRange: AnalyticsDateRange }) {
  const { input, sessionsPending, sessionsFailed } = useRepPerformanceInputs(dateRange);
  const homeSessions = useRepHomeSessionsQuery();
  const flock = useFlockOverviewData();

  const firstLoad = (sessionsPending && !sessionsFailed) || (homeSessions.isPending && !homeSessions.isError);
  if (firstLoad) {
    return (
      <div aria-busy aria-label="Loading your workspace">
        <RouteMorphLoading label="Loading your workspace" variant="embedded" />
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-8 pb-6">
      <div className="flex min-w-0 flex-col gap-[14px]">
        {header}

        <motion.div
          className="shrink-0"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE, delay: 0.04 }}
        >
          <RepAnalyticsKpiStrip {...input} caption={`Key metrics · ${analyticsRangeMetricsCaption(dateRange)}`} />
        </motion.div>

        <motion.div
          className="w-full min-w-0 shrink-0"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: EASE, delay: 0.08 }}
        >
          <RepImprovementChart />
        </motion.div>
      </div>

      <Reveal label="Continue learning and activity" className="min-w-0" delay={0.16}>
        <div className="grid min-w-0 grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
          <div className="flex min-h-[28rem] min-w-0 flex-col">
            <RepContinueLearningCard />
          </div>
          <div className="flex min-h-[28rem] min-w-0 flex-col">
            <RecentNotificationsCard hideTimelineHeader className="h-full min-h-0 w-full flex-1" />
          </div>
        </div>
      </Reveal>

      <Reveal label="Practice and leaderboard" className="min-w-0" delay={0.24}>
        <div className="mb-4 grid min-w-0 grid-cols-1 items-stretch gap-4 lg:grid-cols-5">
          <div className="flex min-h-[20rem] min-w-0 lg:col-span-3">
            <RepLastCallCoachingCard />
          </div>
          <div className="flex min-h-[20rem] min-w-0 lg:col-span-2">
            <RepThisWeekCard />
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-1 items-stretch gap-4 lg:grid-cols-5">
          <div className="flex min-h-[20rem] min-w-0 lg:col-span-3">
            <RepRecentSessionsCard />
          </div>
          <div className="flex min-h-[20rem] min-w-0 lg:col-span-2">
            <RepLeaderboardPreviewCard />
          </div>
        </div>
      </Reveal>

      <Reveal label="Flock" className="min-w-0" delay={0.32}>
        <FlockOverviewPanel
          drops={flock.drops}
          news={flock.news}
          mentionDrops={flock.mentionDrops}
          mentionNotifications={flock.mentionNotifications}
          loading={flock.loading}
        />
      </Reveal>
    </div>
  );
}
