'use client';

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { RecentNotificationsCard } from '@/components/notifications/RecentNotificationsCard';
import { FlockOverviewPanel } from '@/components/workspace/ops/FlockOverviewPanel';
import { useFlockOverviewData } from '@/components/workspace/ops/useFlockOverviewData';
import { RepAnalyticsKpiStrip } from '@/features/analytics/rep/RepAnalyticsKpiStrip';
import { RepAnalyticsChartBoard } from '@/features/analytics/rep/RepAnalyticsChartBoard';
import { useRepPerformanceInputs } from '@/features/analytics/rep/useRepPerformanceInputs';
import { RepContinueLearningCard } from '@/features/home/RepContinueLearningCard';
import { RepCardLink } from '@/features/home/RepOverviewCardShell';
import { RepRecentSessionsCard } from '@/features/home/RepPracticeInsightCards';
import { RepLastCallCoachingCard, RepThisWeekCard } from '@/features/home/RepGrowthCards';
import { RepLeaderboardPreviewCard } from '@/features/home/RepOverviewSnapshotCards';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';

const EASE = [0.22, 1, 0.36, 1] as const;
const SINGLE_CHART =
  'min-w-0 [&>section]:h-full [&>section]:grid-cols-1 xl:[&>section]:grid-cols-1 [&>section>*]:h-full [&>section>*>section]:h-full';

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

function SectionHeading({ eyebrow, title, action }: { eyebrow: string; title: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">{eyebrow}</p>
        <h2 className="mt-0.5 text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-base">{title}</h2>
      </div>
      {action ? <div className="shrink-0 pb-0.5">{action}</div> : null}
    </div>
  );
}

/** Rep overview — same section order and rhythm as the admin workspace overview, scoped to the signed-in rep. */
export function RepOverviewBody({ header, dateRange }: { header: ReactNode; dateRange: AnalyticsDateRange }) {
  const { input, allTimeScores, chartSessions } = useRepPerformanceInputs(dateRange);
  const paceFallback = input.scores.length < 2 && allTimeScores.length >= 2;
  const flock = useFlockOverviewData();
  const chartProps = { volume: input.volume, scores: input.scores, skills: input.skills, sessions: chartSessions };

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
          <RepAnalyticsKpiStrip {...input} />
        </motion.div>

        <motion.div
          className={`w-full shrink-0 ${SINGLE_CHART}`}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: EASE, delay: 0.08 }}
        >
          <RepAnalyticsChartBoard
            charts={['pace']}
            {...chartProps}
            scores={paceFallback ? allTimeScores : input.scores}
            paceSubtitle={
              paceFallback
                ? 'No scored sessions in this range, so this uses your all time scores. Dashed line continues that pace.'
                : undefined
            }
          />
        </motion.div>
      </div>

      <Reveal label="What to do next" className="min-w-0" delay={0.16}>
        <SectionHeading eyebrow="Your workspace" title="What to do next" />
        <div className="grid min-w-0 grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
          <div className="flex min-h-[28rem] min-w-0 flex-col">
            <RepContinueLearningCard />
          </div>
          <div className="flex min-h-[28rem] min-w-0 flex-col">
            <RecentNotificationsCard className="h-full min-h-0 w-full flex-1" />
          </div>
        </div>
      </Reveal>

      <Reveal label="Your practice" className="min-w-0" delay={0.24}>
        <SectionHeading
          eyebrow="Your practice"
          title="How you're doing and what to work on"
          action={<RepCardLink href="/training">Training Hub</RepCardLink>}
        />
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

      <Reveal label="Your team" className="min-w-0" delay={0.32}>
        <SectionHeading
          eyebrow="Your team"
          title="What's happening"
          action={<RepCardLink href="/flock">Open Flock</RepCardLink>}
        />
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
