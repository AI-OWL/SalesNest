'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { EmptyPanel, ViewMotion } from '@/components/analytics/analyticsUi';
import { VoiceAnalyticsHeader, type VoiceView } from '@/components/analytics/adminPage/voiceAnalyticsUi';
import { VoiceCoachingFocusCharts } from '@/components/analytics/adminPage/VoiceCoachingFocusCharts';
import { VoicePracticeTrendChart } from '@/components/analytics/adminPage/VoicePracticeTrendChart';
import { VoiceRepScoreChart } from '@/components/analytics/adminPage/VoiceRepScoreChart';
import { VoiceScoreDistributionPanel } from '@/components/analytics/adminPage/VoiceScoreDistributionPanel';
import { VoiceSessionFunnelChart } from '@/components/analytics/adminPage/VoiceSessionFunnelChart';
import {
  AdminBlock,
  AdminDetailTable,
  AdminPill,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { Input } from '@/components/ui/input';
import type { VoiceLiveAnalyticsPayload } from '@/features/hatch-admin/api';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import {
  buildRepRows,
  buildScoreBands,
  buildSessionFunnel,
  buildSkillRows,
  buildThemeRows,
  buildVoiceSummary,
  buildVolumeSeries,
  scoreTone,
  truncateLabel,
} from '@/lib/analytics/voiceAnalyticsDerived';

export function VoiceLiveAnalyticsSection({
  data,
  dateRange,
}: {
  data: VoiceLiveAnalyticsPayload;
  dateRange: AnalyticsDateRange;
}) {
  const [view, setView] = useState<VoiceView>('overview');
  const [query, setQuery] = useState('');

  const summary = useMemo(() => buildVoiceSummary(data), [data]);
  const funnel = useMemo(() => buildSessionFunnel(data), [data]);
  const volume = useMemo(() => buildVolumeSeries(data), [data]);
  const bands = useMemo(() => buildScoreBands(data), [data]);
  const skills = useMemo(() => buildSkillRows(data), [data]);
  const themes = useMemo(() => buildThemeRows(data), [data]);
  const reps = useMemo(() => buildRepRows(data), [data]);

  const q = query.trim().toLowerCase();
  const filteredReps = useMemo(() => {
    if (!q) return reps;
    return reps.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.weakestSkill?.toLowerCase().includes(q) ?? false),
    );
  }, [reps, q]);

  if (data.practice_sessions === 0 && reps.length === 0) {
    return (
      <ViewMotion>
        <VoiceAnalyticsHeader
          summary={summary}
          dateRange={dateRange}
          view={view}
          onViewChange={setView}
          repCount={0}
          skillCount={0}
        />
        <EmptyPanel
          title="No voice training yet"
          hint="When reps start voice or text practice in the training hub, analytics will appear here."
        />
      </ViewMotion>
    );
  }

  return (
    <ViewMotion>
      <VoiceAnalyticsHeader
        summary={summary}
        dateRange={dateRange}
        view={view}
        onViewChange={(next) => {
          setView(next);
          setQuery('');
        }}
        repCount={reps.length}
        skillCount={skills.length}
      />

      {view === 'overview' ? (
        <>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-5 xl:items-start">
            <div className="min-w-0 xl:col-span-3">
              <VoicePracticeTrendChart series={volume} />
            </div>
            <div className="min-w-0 xl:col-span-2">
              <VoiceSessionFunnelChart steps={funnel} abandoned={summary.abandonedSessions} />
            </div>
          </div>
          <VoiceScoreDistributionPanel bands={bands} totalScored={summary.scoredSessions} />
        </>
      ) : null}

      {view === 'coaching' ? (
        <VoiceCoachingFocusCharts skills={skills} themes={themes} />
      ) : null}

      {view === 'reps' ? (
        <>
          <VoiceRepScoreChart reps={reps} />
          <AdminBlock
            title="Rep roster"
            subtitle={`${filteredReps.length} reps with training activity — lowest scores first.`}
            action={
              <div className="relative w-full sm:w-[240px]">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]"
                  aria-hidden
                />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search reps or skills"
                  className="h-9 rounded-[10px] border-[color:var(--line2)] bg-[color:var(--s1)] pl-9"
                  aria-label="Search reps"
                />
              </div>
            }
          >
            <AdminDetailTable
              columns={['Rep', 'Sessions', 'Completed', 'Avg score', 'Weakest skill', 'Status']}
              empty={
                q
                  ? 'No reps match that search.'
                  : 'No training-hub sessions in this window.'
              }
              rows={filteredReps.map((r) => ({
                key: r.userId,
                cells: [
                  <span key="n" className="font-medium text-[color:var(--t1)]">
                    {r.name}
                  </span>,
                  <span key="s" className="tabular-nums">
                    {r.sessionCount}
                  </span>,
                  <span key="c" className="tabular-nums text-[color:var(--t2)]">
                    {r.completedSessions}
                  </span>,
                  r.avgScore == null ? (
                    '—'
                  ) : (
                    <AdminPill key="sc" tone={scoreTone(r.avgScore)}>
                      {r.avgScore}
                    </AdminPill>
                  ),
                  r.weakestSkill ? (
                    <span key="w">
                      {truncateLabel(r.weakestSkill, 32)}
                      {r.weakestScore != null ? (
                        <span className="tabular-nums text-[color:var(--t3)]"> · {r.weakestScore}</span>
                      ) : null}
                    </span>
                  ) : (
                    '—'
                  ),
                  <AdminPill key="st" tone={r.statusTone}>
                    {r.statusLabel}
                  </AdminPill>,
                ],
              }))}
            />
          </AdminBlock>
        </>
      ) : null}
    </ViewMotion>
  );
}
