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
import { VOICE_COACHING_TWIN_PANEL_HEIGHT } from '@/components/analytics/adminPage/voiceCoachingLayout';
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
    () =>
      data.summary
        ? mapVoiceSummaryFromApi(data.summary as unknown as Record<string, unknown>)
        : buildVoiceScope(data, 'all').summary,
    [data],
  );
  const reps = useMemo(() => buildRepRows(data), [data]);
  const performance = useMemo(() => buildRepPerformance(data), [data]);
  const gaps = useMemo(() => buildHubGaps(data, performance), [data, performance]);
  const scoped = useMemo(() => buildVoiceScope(data, 'all'), [data]);
  /** Prefer server org summary for headline KPIs — keeps counts accurate end-to-end. */
  const teamSummary = orgSummary ?? scoped.summary;
  const coachingCommand = useMemo(() => buildVoiceCoachingCommand(data), [data]);

  const coachingCount = useMemo(() => {
    const fromQueue = coachingCommand.priorityQueue.length;
    const fromGaps = gaps.filter((g) => g.severity === 'critical').reduce((n, g) => n + g.count, 0);
    return Math.max(fromQueue, fromGaps, teamSummary.needsCoachingReps);
  }, [coachingCommand.priorityQueue.length, gaps, teamSummary.needsCoachingReps]);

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

  if (data.practice_sessions === 0 && reps.length === 0) {
    return (
      <ViewMotion>
        <VoiceAnalyticsHeader
          summary={teamSummary}
          dateRange={dateRange}
          view={view}
          onViewChange={setView}
          coachingCount={0}
        />
        <EmptyPanel title="No voice practice yet" hint="Data appears after reps use the Training Hub." />
      </ViewMotion>
    );
  }

  return (
    <ViewMotion>
      <VoiceAnalyticsHeader
        summary={teamSummary}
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
        <div className={cn(ADMIN_DENSE_STACK, 'pt-1')}>
          <div className="min-h-[260px] [&_>div]:h-full">
            <VoicePracticeTrendChart series={scoped.volume} />
          </div>

          <div className={ADMIN_TWO_COL_GRID}>
            <div className="min-h-[260px] [&_>div]:h-full">
              <VoiceSessionFunnelChart
                steps={scoped.funnel}
                abandoned={teamSummary.abandonedSessions}
                inProgress={teamSummary.inProgressSessions}
                dropped={teamSummary.droppedSessions}
                droppedRatePct={teamSummary.droppedRatePct}
              />
            </div>
            <VoiceTrainingHubInsightsPanel
              gaps={gaps}
              onGapClick={onGapClick}
              onOpenCoaching={() => setView('coaching')}
            />
          </div>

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
        <div className={cn(ADMIN_DENSE_STACK, 'pt-1')}>
          <VoiceCoachingLoadPanel command={coachingCommand} onRepClick={openRep} />

          <div className={cn('grid grid-cols-1 md:grid-cols-2 md:items-stretch', ADMIN_DENSE_GAP)}>
            <div className={cn('flex min-h-0 flex-col', VOICE_COACHING_TWIN_PANEL_HEIGHT)}>
              <VoiceSkillHeatmapPanel
                skills={coachingCommand.skillCommand}
                onRepClick={openRep}
              />
            </div>
            <div className={cn('flex min-h-0 flex-col', VOICE_COACHING_TWIN_PANEL_HEIGHT)}>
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
