'use client';

import { useMemo, useState } from 'react';
import { EmptyPanel, ViewMotion } from '@/components/analytics/analyticsUi';
import { VoiceAnalyticsHeader, type VoiceView } from '@/components/analytics/adminPage/voiceAnalyticsUi';
import {
  VoiceCoachingEffectivenessPanel,
  VoiceCoachingLoadPanel,
} from '@/components/analytics/adminPage/VoiceCoachingLoadPanel';
import { VoicePerformanceBoard } from '@/components/analytics/adminPage/VoicePerformanceBoard';
import { VoicePracticeTrendChart } from '@/components/analytics/adminPage/VoicePracticeTrendChart';
import { VoiceRepCoachingQueuePanel } from '@/components/analytics/adminPage/VoiceRepCoachingQueuePanel';
import { VoiceRepDetailDialog } from '@/components/analytics/adminPage/VoiceRepDetailDialog';
import { VoiceSessionFunnelChart } from '@/components/analytics/adminPage/VoiceSessionFunnelChart';
import { VoiceSkillHeatmapPanel } from '@/components/analytics/adminPage/VoiceSkillHeatmapPanel';
import { VoiceTrainingHubInsightsPanel } from '@/components/analytics/adminPage/VoiceTrainingHubInsightsPanel';
import {
  ADMIN_DENSE_GAP,
  ADMIN_DENSE_STACK,
  ADMIN_TWO_COL_GRID,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import type { VoiceLiveAnalyticsPayload } from '@/features/hatch-admin/api';
import type { ReportConversation } from '@/components/analytics/adminPage/AnalyticsReportReading';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import {
  buildHubGaps,
  buildRepPerformance,
  buildRepRows,
  buildVoiceScope,
  findRepPayload,
  type VoiceHubGap,
  type VoiceRepRow,
} from '@/lib/analytics/voiceAnalyticsDerived';
import { buildVoiceCoachingCommand } from '@/lib/analytics/voiceCoachingCommand';
import { mapVoiceSummaryFromApi } from '@/lib/analytics/mapAdminAnalyticsApi';
import { ChartCard } from '@/components/analytics/ui/ChartCard';
import { Leaderboard } from '@/components/analytics/ui/Leaderboard';
import { cn } from '@/lib/utils';

export function VoiceLiveAnalyticsSection({
  data,
  dateRange,
  focusConversation,
}: {
  data: VoiceLiveAnalyticsPayload;
  dateRange: AnalyticsDateRange;
  focusConversation?: ReportConversation | null;
}) {
  const [view, setView] = useState<VoiceView>('overview');
  const [detailRep, setDetailRep] = useState<VoiceRepRow | null>(null);
  const [gapFocus, setGapFocus] = useState<VoiceHubGap | null>(null);

  const orgSummary = useMemo(
    () => (data.summary ? mapVoiceSummaryFromApi(data.summary) : null),
    [data.summary],
  );
  const reps = useMemo(() => buildRepRows(data), [data]);
  const performance = useMemo(() => buildRepPerformance(data), [data]);
  const gaps = useMemo(() => buildHubGaps(data, performance), [data, performance]);
  const scoped = useMemo(() => buildVoiceScope(data, 'all'), [data]);
  const coachingCommand = useMemo(() => buildVoiceCoachingCommand(data), [data]);

  const coachingCount = useMemo(() => {
    const fromQueue = coachingCommand.priorityQueue.length;
    const fromGaps = gaps.filter((g) => g.severity === 'critical').reduce((n, g) => n + g.count, 0);
    return Math.max(fromQueue, fromGaps, scoped.summary.needsCoachingReps);
  }, [coachingCommand.priorityQueue.length, gaps, scoped.summary.needsCoachingReps]);

  const detailPayload = detailRep ? findRepPayload(data, detailRep.userId) : null;

  const openRep = (userId: string) => {
    const rep = reps.find((r) => r.userId === userId);
    if (rep) setDetailRep(rep);
  };

  const onGapClick = (gap: VoiceHubGap) => {
    setGapFocus(gap);
    setView('overview');
    requestAnimationFrame(() => {
      document.getElementById('voice-rep-performance')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  };

  if (!orgSummary) return null;

  if (data.practice_sessions === 0 && reps.length === 0) {
    return (
      <ViewMotion>
        <VoiceAnalyticsHeader
          summary={orgSummary}
          dateRange={dateRange}
          view={view}
          onViewChange={setView}
          coachingCount={0}
        />
        <EmptyPanel
          title="No voice training yet"
          hint="Have reps run voice or text practice in the training hub — scores, funnels, and coaching queues will populate automatically."
        />
      </ViewMotion>
    );
  }

  return (
    <ViewMotion>
      <VoiceAnalyticsHeader
        summary={scoped.summary}
        dateRange={dateRange}
        view={view}
        onViewChange={(v) => {
          setView(v);
          if (v !== 'overview') setGapFocus(null);
        }}
        coachingCount={coachingCount}
        focus={
          focusConversation
            ? {
                label: [focusConversation.repName, focusConversation.title].filter(Boolean).join(' · '),
                score: focusConversation.score,
              }
            : null
        }
      />

      {view === 'overview' ? (
        <div className={cn('space-y-4', ADMIN_DENSE_GAP)}>
          <div className={ADMIN_TWO_COL_GRID}>
            <VoiceTrainingHubInsightsPanel
              gaps={gaps}
              onGapClick={onGapClick}
              onOpenCoaching={() => setView('coaching')}
            />
            <div className="min-h-[280px] [&_>div]:h-full">
              <VoiceSessionFunnelChart
                steps={scoped.funnel}
                abandoned={scoped.summary.abandonedSessions}
                inProgress={scoped.summary.inProgressSessions}
                dropped={scoped.summary.droppedSessions}
                droppedRatePct={scoped.summary.droppedRatePct}
              />
            </div>
          </div>

          <div className="min-h-[280px] [&_>div]:h-full">
            <VoicePracticeTrendChart series={scoped.volume} />
          </div>

          <ChartCard title="Leaderboard" subtitle="Highest average score in this range.">
            <Leaderboard
              rows={[...performance]
                .filter((row) => row.avgScore != null)
                .sort((a, b) => (b.avgScore ?? 0) - (a.avgScore ?? 0))
                .slice(0, 6)
                .map((row) => ({
                  id: row.userId,
                  name: row.name,
                  pct: Math.round(row.avgScore ?? 0),
                  valueLabel: row.avgScore == null ? '—' : String(Math.round(row.avgScore)),
                  meta: row.statusLabel,
                }))}
              onSelect={openRep}
              emptyTitle="No scored reps yet"
              emptyHint="Scores appear after practice conversations are graded."
            />
          </ChartCard>

          <div id="voice-rep-performance">
            <VoicePerformanceBoard
              rows={performance}
              focusUserIds={gapFocus?.userIds ?? null}
              focusLabel={gapFocus ? gapFocus.title : null}
              onRepClick={openRep}
              onClearFocus={() => setGapFocus(null)}
            />
          </div>
        </div>
      ) : null}

      {view === 'coaching' ? (
        <div className={ADMIN_DENSE_STACK}>
          <VoiceCoachingLoadPanel command={coachingCommand} onRepClick={openRep} />

          <div
            className={cn(
              'grid grid-cols-1 md:grid-cols-2 md:auto-rows-fr md:items-stretch',
              ADMIN_DENSE_GAP,
            )}
          >
            <div className="flex min-h-0 flex-col md:h-full [&_>section]:h-full [&_>section]:min-h-0">
              <VoiceSkillHeatmapPanel
                skills={coachingCommand.skillCommand}
                onRepClick={openRep}
              />
            </div>
            <div className="flex min-h-0 flex-col md:h-full [&_>section]:h-full [&_>section]:min-h-0">
              <VoiceCoachingEffectivenessPanel
                rows={coachingCommand.effectiveness}
                onRepClick={openRep}
              />
            </div>
          </div>

          <VoiceRepCoachingQueuePanel perRep={data.per_rep} onRepClick={openRep} />
        </div>
      ) : null}

      <VoiceRepDetailDialog
        rep={detailRep}
        payload={detailPayload}
        onClose={() => setDetailRep(null)}
      />
    </ViewMotion>
  );
}
