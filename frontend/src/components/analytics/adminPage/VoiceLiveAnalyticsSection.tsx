'use client';

import { useEffect, useMemo, useState } from 'react';
import { EmptyPanel, ViewMotion } from '@/components/analytics/analyticsUi';
import { VoiceAnalyticsHeader, type VoiceView } from '@/components/analytics/adminPage/voiceAnalyticsUi';
import {
  VoiceCoachingEffectivenessPanel,
  VoiceCoachingLoadPanel,
} from '@/components/analytics/adminPage/VoiceCoachingLoadPanel';
import { VoicePerformanceBoard } from '@/components/analytics/adminPage/VoicePerformanceBoard';
import { VoicePracticeTrendChart } from '@/components/analytics/adminPage/VoicePracticeTrendChart';
import {
  VoiceModePie,
  VoiceRepScoreBarChart,
  VoiceRepScoreCompareChart,
  VoiceRepSessionCompareChart,
  VoiceRepVolumeBarChart,
  VoiceScoreBandPie,
} from '@/components/analytics/adminPage/VoiceRepCompareCharts';
import {
  toVoiceRepOption,
  VoiceRepMultiSelect,
  type VoiceRepOption,
} from '@/components/analytics/adminPage/VoiceRepMultiSelect';
import { VoiceRepCoachingQueuePanel } from '@/components/analytics/adminPage/VoiceRepCoachingQueuePanel';
import { VoiceRepDetailDialog } from '@/components/analytics/adminPage/VoiceRepDetailDialog';
import { VoiceSessionFunnelChart } from '@/components/analytics/adminPage/VoiceSessionFunnelChart';
import { VoiceSkillHeatmapPanel } from '@/components/analytics/adminPage/VoiceSkillHeatmapPanel';
import { VoiceTrainingHubInsightsPanel } from '@/components/analytics/adminPage/VoiceTrainingHubInsightsPanel';
import { VoiceDeliveryPracticePanel } from '@/components/analytics/adminPage/VoiceDeliveryPracticePanel';
import {
  ADMIN_DENSE_GAP,
  ADMIN_DENSE_STACK,
  ADMIN_TWO_COL_GRID,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import type {
  AnalyticsSearchableMemberRow,
  VoiceLiveAnalyticsPayload,
} from '@/features/hatch-admin/api';
import type { ReportConversation } from '@/components/analytics/adminPage/AnalyticsReportReading';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import {
  buildHubGaps,
  buildRepPerformance,
  buildRepRows,
  buildVoiceScope,
  buildVoiceSummary,
  filterVoiceDataToReps,
  findRepPayload,
  type VoiceHubGap,
  type VoiceRepRow,
} from '@/lib/analytics/voiceAnalyticsDerived';
import { buildVoiceCoachingCommand } from '@/lib/analytics/voiceCoachingCommand';
import { ChartCard } from '@/components/analytics/ui/ChartCard';
import { Leaderboard } from '@/components/analytics/ui/Leaderboard';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

const MAX_COMPARE = 8;

function defaultTeamSelection(options: VoiceRepOption[]): string[] {
  if (options.length === 0) return [];
  const withSessions = [...options].sort(
    (a, b) => (b.sessionCount ?? 0) - (a.sessionCount ?? 0),
  );
  return withSessions.slice(0, Math.min(4, withSessions.length)).map((o) => o.userId);
}

export function VoiceLiveAnalyticsSection({
  data,
  dateRange,
  focusConversation,
  members,
}: {
  data: VoiceLiveAnalyticsPayload;
  dateRange: AnalyticsDateRange;
  focusConversation?: ReportConversation | null;
  members?: AnalyticsSearchableMemberRow[];
}) {
  const currentUserId = useAuthStore((s) => s.user?.id ?? null);
  const [view, setView] = useState<VoiceView>('team');
  const [detailRep, setDetailRep] = useState<VoiceRepRow | null>(null);
  const [gapFocus, setGapFocus] = useState<VoiceHubGap | null>(null);
  const [selectedRepIds, setSelectedRepIds] = useState<string[]>([]);
  const [didInitSelection, setDidInitSelection] = useState(false);

  const repOptions = useMemo(() => {
    const byId = new Map<string, VoiceRepOption>();
    for (const m of members ?? []) {
      byId.set(m.user_id, toVoiceRepOption(m));
    }
    for (const r of data.per_rep) {
      const existing = byId.get(r.user_id);
      byId.set(
        r.user_id,
        toVoiceRepOption({
          user_id: r.user_id,
          full_name: r.full_name ?? existing?.name,
          email: existing?.email,
          session_count: r.session_count,
        }),
      );
    }
    for (const a of data.assigned_scenarios ?? []) {
      if (byId.has(a.user_id)) continue;
      byId.set(
        a.user_id,
        toVoiceRepOption({
          user_id: a.user_id,
          full_name: a.full_name,
          session_count: a.session_count,
        }),
      );
    }
    return [...byId.values()].sort((a, b) => {
      const ds = (b.sessionCount ?? 0) - (a.sessionCount ?? 0);
      if (ds !== 0) return ds;
      return a.name.localeCompare(b.name);
    });
  }, [data.assigned_scenarios, data.per_rep, members]);

  useEffect(() => {
    if (didInitSelection || repOptions.length === 0) return;
    setSelectedRepIds(defaultTeamSelection(repOptions));
    setDidInitSelection(true);
  }, [didInitSelection, repOptions]);

  useEffect(() => {
    if (!didInitSelection) return;
    const valid = new Set(repOptions.map((o) => o.userId));
    setSelectedRepIds((prev) => {
      const next = prev.filter((id) => valid.has(id));
      if (next.length === prev.length) return prev;
      return next.length > 0 ? next : defaultTeamSelection(repOptions);
    });
  }, [didInitSelection, repOptions]);

  const teamScopedData = useMemo(() => {
    if (selectedRepIds.length === 0) return filterVoiceDataToReps(data, []);
    return filterVoiceDataToReps(data, selectedRepIds);
  }, [data, selectedRepIds]);

  const mineScopedData = useMemo(() => {
    if (!currentUserId) return filterVoiceDataToReps(data, []);
    return filterVoiceDataToReps(data, [currentUserId]);
  }, [currentUserId, data]);

  const activeData = view === 'mine' ? mineScopedData : view === 'team' ? teamScopedData : data;
  const scoped = useMemo(() => buildVoiceScope(activeData, 'all'), [activeData]);
  const summary = useMemo(() => buildVoiceSummary(activeData), [activeData]);

  const reps = useMemo(() => buildRepRows(activeData), [activeData]);
  const performance = useMemo(() => buildRepPerformance(activeData), [activeData]);
  const gaps = useMemo(() => buildHubGaps(data, buildRepPerformance(data)), [data]);
  const coachingCommand = useMemo(() => buildVoiceCoachingCommand(data), [data]);

  const coachingCount = useMemo(() => {
    const fromQueue = coachingCommand.priorityQueue.length;
    const fromGaps = gaps.filter((g) => g.severity === 'critical').reduce((n, g) => n + g.count, 0);
    return Math.max(fromQueue, fromGaps, buildVoiceSummary(data).needsCoachingReps);
  }, [coachingCommand.priorityQueue.length, data, gaps]);

  const detailPayload = detailRep ? findRepPayload(data, detailRep.userId) : null;

  const openRep = (userId: string) => {
    const fromAll = buildRepRows(data);
    const rep = fromAll.find((r) => r.userId === userId) ?? reps.find((r) => r.userId === userId);
    if (rep) setDetailRep(rep);
  };

  const onGapClick = (gap: VoiceHubGap) => {
    setGapFocus(gap);
    setView('team');
    if (gap.userIds.length > 0) {
      setSelectedRepIds(gap.userIds.slice(0, MAX_COMPARE));
    }
    requestAnimationFrame(() => {
      document.getElementById('voice-rep-performance')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  };

  const scopeHint =
    view === 'mine'
      ? 'Your Training Hub practice'
      : selectedRepIds.length === 0
        ? 'No reps selected'
        : selectedRepIds.length === 1
          ? '1 rep selected'
          : `${selectedRepIds.length} reps selected`;

  const teamToolbar =
    view === 'team' ? (
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <p className="max-w-xl text-sn-sm leading-relaxed text-[color:var(--t2)]">
          Select your reps, keep the page date range, and compare sessions, scores, and channel mix.
          Charts use live Training Hub data — not yours unless a rep is you.
        </p>
        <VoiceRepMultiSelect
          options={repOptions}
          selectedIds={selectedRepIds}
          onChange={setSelectedRepIds}
          maxSelect={MAX_COMPARE}
          className="sm:items-end"
        />
      </div>
    ) : view === 'mine' ? (
      <p className="max-w-xl text-sn-sm leading-relaxed text-[color:var(--t2)]">
        Your own scenario practice and scores for the selected range. Team charts stay on the Team
        tab.
      </p>
    ) : null;

  const emptyOrg = data.practice_sessions === 0 && data.per_rep.length === 0;

  if (emptyOrg && view !== 'mine') {
    return (
      <ViewMotion>
        <VoiceAnalyticsHeader
          summary={summary}
          dateRange={dateRange}
          view={view}
          onViewChange={setView}
          coachingCount={0}
          scopeHint={scopeHint}
          toolbar={teamToolbar}
        />
        <EmptyPanel
          title="No voice training yet"
          hint="Have reps run voice or text practice in the training hub — scores, funnels, and coaching queues will populate automatically."
        />
      </ViewMotion>
    );
  }

  const showTeamCompare = view === 'team' && selectedRepIds.length >= 2;
  const showTeamSingle = view === 'team' && selectedRepIds.length <= 1;
  const showMine = view === 'mine';

  return (
    <ViewMotion>
      <VoiceAnalyticsHeader
        summary={summary}
        dateRange={dateRange}
        view={view}
        onViewChange={(v) => {
          setView(v);
          if (v !== 'team') setGapFocus(null);
        }}
        coachingCount={coachingCount}
        scopeHint={scopeHint}
        toolbar={teamToolbar}
        focus={
          focusConversation
            ? {
                label: [focusConversation.repName, focusConversation.title]
                  .filter(Boolean)
                  .join(' · '),
                score: focusConversation.score,
              }
            : null
        }
      />

      {view === 'team' || view === 'mine' ? (
        <div className={cn('space-y-4', ADMIN_DENSE_GAP)}>
          {showMine && !currentUserId ? (
            <EmptyPanel
              title="Sign in required"
              hint="We need your account to load your Training Hub practice."
            />
          ) : null}

          {showMine && currentUserId && mineScopedData.practice_sessions === 0 ? (
            <EmptyPanel
              title="No practice in this range"
              hint="Run a Training Hub scenario yourself, or widen the date range above."
            />
          ) : null}

          {view === 'team' && selectedRepIds.length === 0 ? (
            <EmptyPanel
              title="Select reps to analyze"
              hint="Use the selector above to pick one or more of your reps. Metrics and charts update from live backend data."
            />
          ) : null}

          {(showTeamCompare || (showMine && mineScopedData.practice_sessions > 0) || showTeamSingle) &&
          !(view === 'team' && selectedRepIds.length === 0) ? (
            <>
              {view === 'team' ? (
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
              ) : (
                <div className={ADMIN_TWO_COL_GRID}>
                  <div className="min-h-[280px] [&_>div]:h-full">
                    <VoiceSessionFunnelChart
                      steps={scoped.funnel}
                      abandoned={scoped.summary.abandonedSessions}
                      inProgress={scoped.summary.inProgressSessions}
                      dropped={scoped.summary.droppedSessions}
                      droppedRatePct={scoped.summary.droppedRatePct}
                    />
                  </div>
                  <div className="min-h-[280px] [&_>div]:h-full">
                    <VoicePracticeTrendChart series={scoped.volume} />
                  </div>
                </div>
              )}

              {showTeamCompare ? (
                <>
                  <div className={ADMIN_TWO_COL_GRID}>
                    <VoiceRepSessionCompareChart data={data} userIds={selectedRepIds} />
                    <VoiceRepScoreCompareChart data={data} userIds={selectedRepIds} />
                  </div>
                  <div className={ADMIN_TWO_COL_GRID}>
                    <VoiceRepScoreBarChart
                      data={data}
                      userIds={selectedRepIds}
                      onRepClick={openRep}
                    />
                    <VoiceRepVolumeBarChart data={data} userIds={selectedRepIds} />
                  </div>
                  <div className={ADMIN_TWO_COL_GRID}>
                    <VoiceScoreBandPie data={teamScopedData} />
                    <VoiceModePie data={teamScopedData} />
                  </div>
                </>
              ) : null}

              {showTeamSingle && selectedRepIds.length === 1 ? (
                <>
                  <div className="min-h-[280px] [&_>div]:h-full">
                    <VoicePracticeTrendChart series={scoped.volume} />
                  </div>
                  <div className={ADMIN_TWO_COL_GRID}>
                    <VoiceScoreBandPie data={teamScopedData} />
                    <VoiceModePie data={teamScopedData} />
                  </div>
                </>
              ) : null}

              {showMine && mineScopedData.practice_sessions > 0 ? (
                <div className={ADMIN_TWO_COL_GRID}>
                  <VoiceScoreBandPie data={mineScopedData} />
                  <VoiceModePie data={mineScopedData} />
                </div>
              ) : null}

              {view === 'team' && data.voice_delivery ? (
                <VoiceDeliveryPracticePanel
                  delivery={data.voice_delivery}
                  selectedRepIds={selectedRepIds}
                  title="Rep voice practice · skill & style"
                />
              ) : null}

              {view === 'mine' && data.voice_delivery && currentUserId ? (
                <VoiceDeliveryPracticePanel
                  delivery={data.voice_delivery}
                  selectedRepIds={[currentUserId]}
                  title="Your voice practice · skill & style"
                />
              ) : null}

              {view === 'team' ? (
                <>
                  <ChartCard title="Leaderboard" subtitle="Highest average score among selected reps.">
                    <Leaderboard
                      rows={[...performance]
                        .filter((row) => row.avgScore != null)
                        .sort((a, b) => (b.avgScore ?? 0) - (a.avgScore ?? 0))
                        .slice(0, 6)
                        .map((row) => ({
                          id: row.userId,
                          name: row.name,
                          pct: Math.round(row.avgScore ?? 0),
                          valueLabel:
                            row.avgScore == null ? '—' : String(Math.round(row.avgScore)),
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
                </>
              ) : null}
            </>
          ) : null}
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
